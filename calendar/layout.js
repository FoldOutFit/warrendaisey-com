/* Side-by-side columns for events that overlap in time. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CalLayout = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function place(items) {
    var list = items.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      return b.end - a.end;
    });
    var clusters = [];
    var cluster = [];
    var clusterEnd = -Infinity;
    list.forEach(function (item) {
      if (!cluster.length || item.start < clusterEnd) {
        cluster.push(item);
        if (item.end > clusterEnd) clusterEnd = item.end;
      } else {
        clusters.push(cluster);
        cluster = [item];
        clusterEnd = item.end;
      }
    });
    if (cluster.length) clusters.push(cluster);
    clusters.forEach(function (group) {
      var columnEnds = [];
      group.forEach(function (item) {
        var col = 0;
        while (col < columnEnds.length && columnEnds[col] > item.start) col += 1;
        columnEnds[col] = item.end;
        item.col = col;
      });
      group.forEach(function (item) { item.cols = columnEnds.length; });
    });
    return list;
  }
  return { place: place };
});
