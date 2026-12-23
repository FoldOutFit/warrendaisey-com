/* Travel data stays on this phone, encrypted with the assistant passphrase.
   The envelope matches assistant/data.enc.json: AES-GCM and PBKDF2-SHA256.
   A new IV is used every save. The passphrase is never sent anywhere. */
(function (global) {
  var text = new TextEncoder();
  var decoded = new TextDecoder();
  var ITERATIONS = 120000;
  var DB = "wd-travel";
  var STORE = "vault";
  var KEY = "main";
  var FALLBACK = "wd-travel-vault";
  var PHOTOS = "photos";

  function fail(code, message) {
    var err = new Error(message);
    err.code = code;
    return err;
  }

  function b64encode(bytes) {
    var bin = "";
    var step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(bin);
  }

  function b64decode(value) {
    var clean = String(value || "").replace(/\s/g, "");
    if (!clean || /[^A-Za-z0-9+/=]/.test(clean)) throw fail("format", "Saved travel data is incomplete.");
    var bin = atob(clean);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function derive(passphrase, salt, usages) {
    return crypto.subtle.importKey("raw", text.encode(passphrase), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: salt, iterations: ITERATIONS, hash: "SHA-256" },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        usages
      );
    });
  }

  function envelope(salt, iv, cipher) {
    return {
      v: 1,
      alg: "AES-GCM",
      kdf: "PBKDF2-SHA256",
      iterations: ITERATIONS,
      salt: b64encode(salt),
      iv: b64encode(iv),
      ciphertext: b64encode(new Uint8Array(cipher))
    };
  }

  function check(file) {
    if (!file || file.v !== 1 || file.alg !== "AES-GCM" || file.kdf !== "PBKDF2-SHA256") {
      throw fail("format", "Saved travel data wasn’t in a supported format.");
    }
    if (file.iterations !== ITERATIONS || !file.salt || !file.iv || !file.ciphertext) {
      throw fail("format", "Saved travel data is incomplete.");
    }
  }

  function encrypt(passphrase, data, salt) {
    if (!passphrase) return Promise.reject(fail("passphrase", "No key is available."));
    var saltBytes = salt || crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var plain = text.encode(JSON.stringify(data));
    return derive(passphrase, saltBytes, ["encrypt"]).then(function (key) {
      return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, plain).then(function (buf) {
        return envelope(saltBytes, iv, buf);
      });
    });
  }

  function decrypt(passphrase, file) {
    if (!passphrase) return Promise.reject(fail("passphrase", "No key is available."));
    try { check(file); }
    catch (err) { return Promise.reject(err); }
    return derive(passphrase, b64decode(file.salt), ["decrypt"]).then(function (key) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64decode(file.iv) }, key, b64decode(file.ciphertext));
    }).then(function (buf) {
      try { return JSON.parse(decoded.decode(buf)); }
      catch (e) { throw fail("format", "Saved travel data decrypted but wasn’t valid."); }
    }, function (err) {
      if (err && err.code) throw err;
      throw fail("passphrase", "That key did not open the saved travel data.");
    });
  }

  function idb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(fail("store", "This browser has no on-device database."));
        return;
      }
      var req = indexedDB.open(DB, 2);
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
        if (!req.result.objectStoreNames.contains(PHOTOS)) req.result.createObjectStore(PHOTOS);
      };
      req.onsuccess = function () {
        req.result.onversionchange = function () { req.result.close(); };
        resolve(req.result);
      };
      req.onerror = function () { reject(req.error || fail("store", "Couldn’t open on-device storage.")); };
    });
  }

  function idbGet() {
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, "readonly");
        var req = tx.objectStore(STORE).get(KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function idbPut(file) {
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(file, KEY);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function idbDel() {
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(KEY);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  /* Trip photos live in their own store, one encrypted record per image, so
     the main file stays small. */
  function photoTx(mode, run) {
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(PHOTOS, mode);
        var out = run(tx.objectStore(PHOTOS));
        tx.oncomplete = function () { resolve(out && "result" in out ? out.result : undefined); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function readFallback() {
    try { return JSON.parse(localStorage.getItem(FALLBACK) || "null"); }
    catch (e) { return null; }
  }

  function open(passphrase) {
    var saltBytes = null;
    var keyPromise = null;

    function keyFor(salt) {
      var mark = b64encode(salt);
      if (keyPromise && keyPromise.mark === mark) return keyPromise.promise;
      var promise = derive(passphrase, salt, ["encrypt", "decrypt"]);
      keyPromise = { mark: mark, promise: promise };
      return promise;
    }

    function readFile() {
      return idbGet().catch(function () { return readFallback(); }).then(function (file) {
        if (file) return file;
        return readFallback();
      });
    }

    function writeFile(file) {
      return idbPut(file).then(function () {
        try { localStorage.removeItem(FALLBACK); } catch (e) {}
      }, function () {
        localStorage.setItem(FALLBACK, JSON.stringify(file));
      });
    }

    function load() {
      return readFile().then(function (file) {
        if (!file) return null;
        check(file);
        saltBytes = b64decode(file.salt);
        return keyFor(saltBytes).then(function (key) {
          return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64decode(file.iv) }, key, b64decode(file.ciphertext));
        }).then(function (buf) {
          try { return JSON.parse(decoded.decode(buf)); }
          catch (e) { throw fail("format", "Saved travel data decrypted but wasn’t valid."); }
        });
      });
    }

    function ensureSalt() {
      return saltBytes ? Promise.resolve(saltBytes) : readFile().then(function (file) {
        if (saltBytes) return saltBytes;
        if (file && file.salt) saltBytes = b64decode(file.salt);
        else saltBytes = crypto.getRandomValues(new Uint8Array(16));
        return saltBytes;
      });
    }

    function save(data) {
      var ready = ensureSalt();
      return ready.then(function (salt) {
        return keyFor(salt).then(function (key) {
          var iv = crypto.getRandomValues(new Uint8Array(12));
          var plain = text.encode(JSON.stringify(data));
          return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, plain).then(function (buf) {
            return writeFile(envelope(salt, iv, buf));
          });
        });
      });
    }

    function putPhoto(id, bytes) {
      return ensureSalt().then(keyFor).then(function (key) {
        var iv = crypto.getRandomValues(new Uint8Array(12));
        return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, bytes).then(function (buf) {
          return photoTx("readwrite", function (store) { store.put({ iv: iv, data: buf }, id); });
        });
      });
    }

    function getPhoto(id) {
      return photoTx("readonly", function (store) { return store.get(id); }).then(function (record) {
        if (!record) return null;
        return ensureSalt().then(keyFor).then(function (key) {
          return crypto.subtle.decrypt({ name: "AES-GCM", iv: record.iv }, key, record.data);
        });
      });
    }

    function delPhoto(id) {
      return photoTx("readwrite", function (store) { store.delete(id); }).catch(function () {});
    }

    function erase() {
      saltBytes = null;
      keyPromise = null;
      try { localStorage.removeItem(FALLBACK); } catch (e) {}
      return idbDel().catch(function () {}).then(function () {
        return photoTx("readwrite", function (store) { store.clear(); }).catch(function () {});
      });
    }

    return Promise.resolve({ load: load, save: save, erase: erase, putPhoto: putPhoto, getPhoto: getPhoto, delPhoto: delPhoto });
  }

  global.TravelVault = { open: open, encrypt: encrypt, decrypt: decrypt };
})(window);
