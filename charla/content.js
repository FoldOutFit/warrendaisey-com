/* Charla learning content: conversations, sentence practice, Madrid phrases. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CharlaContent = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var conversations = [
    {
      id: "introductions",
      title: "Introductions",
      kicker: "Café · Malasaña",
      blurb: "Meet Lucía at a language exchange and introduce yourself the way people actually do in Spain.",
      partner: "Lucía",
      turns: [
        { role: "partner", es: "¡Hola! ¿Qué tal? Me llamo Lucía.", en: "Hi! How’s it going? My name is Lucía." },
        {
          role: "user",
          prompt: "Say hello, give your name, and say you are pleased to meet her.",
          hint: "Me llamo… Encantado/Encantada de conocerte.",
          answers: [
            "Hola, me llamo Alex. Encantado de conocerte.",
            "Hola, me llamo Alex. Encantada de conocerte.",
            "Hola, soy Alex. Encantado de conocerte.",
            "Hola, soy Alex. Encantada de conocerte.",
            "¡Hola! Me llamo Alex. Mucho gusto."
          ],
          bank: ["Hola", "me", "llamo", "Alex", "soy", "Encantado", "Encantada", "de", "conocerte", "Mucho", "gusto"]
        },
        { role: "partner", es: "Encantada, Alex. ¿De dónde eres?", en: "Nice to meet you, Alex. Where are you from?" },
        {
          role: "user",
          prompt: "Say you are from the United States, from Pennsylvania.",
          hint: "Soy de… Use ser for origin.",
          answers: [
            "Soy de Estados Unidos, de Pennsylvania.",
            "Soy de los Estados Unidos, de Pensilvania.",
            "Soy estadounidense, de Pennsylvania.",
            "Soy de Estados Unidos."
          ],
          bank: ["Soy", "de", "Estados", "Unidos", "Pennsylvania", "Pensilvania", "estadounidense", "los"]
        },
        { role: "partner", es: "¡Qué bien! Yo soy de Madrid. ¿Y a qué te dedicas?", en: "Nice! I’m from Madrid. And what do you do?" },
        {
          role: "user",
          prompt: "Say you are a university student. You study science.",
          hint: "Soy estudiante… Estudio…",
          answers: [
            "Soy estudiante universitario. Estudio ciencias.",
            "Soy estudiante universitaria. Estudio ciencias.",
            "Soy estudiante. Estudio ciencias en la universidad.",
            "Estudio ciencias en la universidad."
          ],
          bank: ["Soy", "estudiante", "universitario", "universitaria", "Estudio", "ciencias", "en", "la", "universidad"]
        },
        { role: "partner", es: "Genial. ¿Hablas español desde hace mucho?", en: "Great. Have you been speaking Spanish for long?" },
        {
          role: "user",
          prompt: "Say you are learning Spanish and you practice a little every day.",
          hint: "Estoy aprendiendo… Practico…",
          answers: [
            "Estoy aprendiendo español. Practico un poco todos los días.",
            "Estoy aprendiendo español y practico un poco cada día.",
            "Aprendo español y practico un poco todos los días."
          ],
          bank: ["Estoy", "aprendiendo", "español", "Practico", "un", "poco", "todos", "los", "días", "cada", "día", "Aprendo"]
        },
        { role: "partner", es: "Se nota. ¿Quieres que hablemos un rato más?", en: "It shows. Want to talk a bit longer?" },
        {
          role: "user",
          prompt: "Say yes, thank you, and that you have to go soon but it was a pleasure.",
          hint: "Sí, gracias… Tengo que irme… Ha sido un placer.",
          answers: [
            "Sí, gracias. Tengo que irme pronto, pero ha sido un placer.",
            "Sí, gracias. Tengo que irme pronto, pero fue un placer.",
            "Sí, gracias. Me tengo que ir pronto, pero ha sido un placer."
          ],
          bank: ["Sí", "gracias", "Tengo", "que", "irme", "pronto", "pero", "ha", "sido", "un", "placer", "fue", "Me"]
        },
        { role: "partner", es: "¡Claro! Encantada de hablar contigo. ¡Hasta luego!", en: "Of course! Lovely talking with you. See you later!" }
      ]
    },
    {
      id: "food",
      title: "Ordering Food",
      kicker: "Bar · La Latina",
      blurb: "Order at a Madrid bar: coffee, a tapa, and the bill — with the phrases waiters expect.",
      partner: "Camarero",
      turns: [
        { role: "partner", es: "¡Hola! ¿Qué os pongo?", en: "Hi! What can I get you all? (Spain often uses os/vosotros with a group.)" },
        {
          role: "user",
          prompt: "Ask for a coffee with milk and a glass of water, please.",
          hint: "Un café con leche y un vaso de agua, por favor.",
          answers: [
            "Un café con leche y un vaso de agua, por favor.",
            "Quiero un café con leche y un vaso de agua, por favor.",
            "Me pone un café con leche y un vaso de agua, por favor.",
            "Para mí, un café con leche y un vaso de agua, por favor."
          ],
          bank: ["Un", "café", "con", "leche", "y", "un", "vaso", "de", "agua", "por", "favor", "Quiero", "Me", "pone", "Para", "mí"]
        },
        { role: "partner", es: "Marchando. ¿Algo de comer?", en: "Coming up. Anything to eat?" },
        {
          role: "user",
          prompt: "Ask what tapas they have today.",
          hint: "¿Qué tapas hay hoy? or ¿Qué tenéis de tapas?",
          answers: [
            "¿Qué tapas hay hoy?",
            "¿Qué tenéis de tapas?",
            "¿Qué tapas tenéis hoy?",
            "¿Qué hay de tapas hoy?"
          ],
          bank: ["Qué", "tapas", "hay", "hoy", "tenéis", "de", "Qué"]
        },
        { role: "partner", es: "Hoy hay tortilla, patatas bravas y croquetas de jamón.", en: "Today we have omelette, spicy potatoes, and ham croquettes." },
        {
          role: "user",
          prompt: "Order the tortilla and the croquettes, please.",
          hint: "La tortilla y las croquetas, por favor.",
          answers: [
            "La tortilla y las croquetas, por favor.",
            "Quiero la tortilla y las croquetas, por favor.",
            "Para mí, la tortilla y las croquetas, por favor.",
            "Me pone la tortilla y las croquetas, por favor."
          ],
          bank: ["La", "tortilla", "y", "las", "croquetas", "por", "favor", "Quiero", "Para", "mí", "Me", "pone"]
        },
        { role: "partner", es: "Perfecto. ¿La tortilla con cebolla o sin cebolla?", en: "Perfect. The omelette with onion or without?" },
        {
          role: "user",
          prompt: "Say with onion, please. Then ask if the croquettes are homemade.",
          hint: "Con cebolla… ¿Las croquetas son caseras?",
          answers: [
            "Con cebolla, por favor. ¿Las croquetas son caseras?",
            "Con cebolla, por favor. ¿Son caseras las croquetas?",
            "Con cebolla, por favor. ¿Las croquetas están caseras?"
          ],
          bank: ["Con", "cebolla", "por", "favor", "Las", "croquetas", "son", "caseras", "están"]
        },
        { role: "partner", es: "Sí, caseras. Ahora os lo traigo.", en: "Yes, homemade. I’ll bring it right over." },
        {
          role: "user",
          prompt: "Later, ask for the bill, please.",
          hint: "In Spain people say la cuenta, not la cuenta de restaurante in English order.",
          answers: [
            "La cuenta, por favor.",
            "¿Me trae la cuenta, por favor?",
            "¿Nos trae la cuenta, por favor?",
            "La cuenta, por favor. ¿Se puede pagar con tarjeta?"
          ],
          bank: ["La", "cuenta", "por", "favor", "Me", "trae", "Nos", "Se", "puede", "pagar", "con", "tarjeta"]
        },
        { role: "partner", es: "Aquí tenéis. Son catorce euros. ¿Pagáis juntos?", en: "Here you go. That’s fourteen euros. Paying together?" }
      ]
    },
    {
      id: "plans",
      title: "Making Plans",
      kicker: "WhatsApp · this weekend",
      blurb: "Make weekend plans with a friend: suggest a time, a neighborhood, and a backup if it rains.",
      partner: "Diego",
      turns: [
        { role: "partner", es: "¡Ey! ¿Qué haces este sábado?", en: "Hey! What are you doing this Saturday?" },
        {
          role: "user",
          prompt: "Say you don’t have plans and ask if he wants to do something.",
          hint: "No tengo planes. ¿Quieres…?",
          answers: [
            "No tengo planes. ¿Quieres hacer algo?",
            "No tengo planes. ¿Quieres quedar?",
            "No tengo nada. ¿Quieres hacer algo?",
            "Estoy libre. ¿Quieres hacer algo?"
          ],
          bank: ["No", "tengo", "planes", "nada", "Quieres", "hacer", "algo", "quedar", "Estoy", "libre"]
        },
        { role: "partner", es: "¡Vale! ¿Te apetece ir al Rastro por la mañana?", en: "Okay! Do you feel like going to El Rastro in the morning?" },
        {
          role: "user",
          prompt: "Say yes, you would love to, and ask what time you should meet.",
          hint: "Sí, me encantaría. ¿A qué hora quedamos?",
          answers: [
            "Sí, me encantaría. ¿A qué hora quedamos?",
            "Sí, me encanta la idea. ¿A qué hora quedamos?",
            "Sí, me apetece. ¿A qué hora quedamos?",
            "Vale, me encantaría. ¿A qué hora quedamos?"
          ],
          bank: ["Sí", "me", "encantaría", "encanta", "apetece", "Vale", "A", "qué", "hora", "quedamos"]
        },
        { role: "partner", es: "¿Quedamos a las once en la puerta de Tirso de Molina?", en: "Shall we meet at eleven at the Tirso de Molina exit?" },
        {
          role: "user",
          prompt: "Agree, and say eleven is perfect. Ask if you can have lunch afterwards.",
          hint: "Vale, a las once es perfecto. ¿Comemos después?",
          answers: [
            "Vale, a las once es perfecto. ¿Comemos después?",
            "Perfecto, a las once. ¿Podemos comer después?",
            "Vale. A las once es perfecto. ¿Comemos luego?"
          ],
          bank: ["Vale", "a", "las", "once", "es", "perfecto", "Perfecto", "Comemos", "después", "luego", "Podemos", "comer"]
        },
        { role: "partner", es: "Claro. Hay un sitio de tapas cerca. Si llueve, ¿qué hacemos?", en: "Sure. There’s a tapas place nearby. If it rains, what do we do?" },
        {
          role: "user",
          prompt: "Suggest going to the Reina Sofía museum if it rains.",
          hint: "Si llueve, podemos ir al Museo Reina Sofía.",
          answers: [
            "Si llueve, podemos ir al Museo Reina Sofía.",
            "Si llueve, vamos al Reina Sofía.",
            "Si llueve, podemos ir al Reina Sofía.",
            "Si llueve, ¿vamos al Museo Reina Sofía?"
          ],
          bank: ["Si", "llueve", "podemos", "ir", "al", "Museo", "Reina", "Sofía", "vamos"]
        },
        { role: "partner", es: "Me parece bien. Te escribo el sábado por la mañana.", en: "Sounds good. I’ll message you Saturday morning." },
        {
          role: "user",
          prompt: "Say great, see you Saturday, and that you are looking forward to it.",
          hint: "Genial, nos vemos el sábado. Tengo ganas.",
          answers: [
            "Genial, nos vemos el sábado. Tengo ganas.",
            "Perfecto, nos vemos el sábado. ¡Tengo ganas!",
            "Vale, hasta el sábado. Tengo muchas ganas."
          ],
          bank: ["Genial", "Perfecto", "Vale", "nos", "vemos", "el", "sábado", "hasta", "Tengo", "ganas", "muchas"]
        },
        { role: "partner", es: "¡Hasta el sábado!", en: "See you Saturday!" }
      ]
    },
    {
      id: "routine",
      title: "Daily Routine",
      kicker: "Piso · weekday morning",
      blurb: "Talk through a weekday: waking up, class, lunch, and evening plans, with reflexive verbs.",
      partner: "Marta",
      turns: [
        { role: "partner", es: "Buenos días. ¿A qué hora te levantas normalmente?", en: "Good morning. What time do you usually get up?" },
        {
          role: "user",
          prompt: "Say you usually get up at seven thirty.",
          hint: "Normalmente me levanto a las… Use the reflexive me.",
          answers: [
            "Normalmente me levanto a las siete y media.",
            "Me levanto a las siete y media.",
            "Suelo levantarme a las siete y media.",
            "Normalmente me levanto a las 7:30."
          ],
          bank: ["Normalmente", "me", "levanto", "a", "las", "siete", "y", "media", "Suelo", "levantarme"]
        },
        { role: "partner", es: "Yo me levanto más tarde. ¿Desayunas en casa?", en: "I get up later. Do you have breakfast at home?" },
        {
          role: "user",
          prompt: "Say yes, you have coffee and toast, then you go to class.",
          hint: "Sí, tomo café y una tostada. Luego voy a clase.",
          answers: [
            "Sí, tomo café y una tostada. Luego voy a clase.",
            "Sí, desayuno café y una tostada y luego voy a clase.",
            "Sí, tomo un café y una tostada. Después voy a clase."
          ],
          bank: ["Sí", "tomo", "café", "y", "una", "tostada", "Luego", "Después", "voy", "a", "clase", "desayuno", "un"]
        },
        { role: "partner", es: "¿Y cómo vas a la universidad?", en: "And how do you get to university?" },
        {
          role: "user",
          prompt: "Say you go by metro. It takes about twenty minutes.",
          hint: "Voy en metro. Tardo unos veinte minutos.",
          answers: [
            "Voy en metro. Tardo unos veinte minutos.",
            "Voy en metro y tardo unos veinte minutos.",
            "Voy en metro. Tardo veinte minutos."
          ],
          bank: ["Voy", "en", "metro", "Tardo", "unos", "veinte", "minutos", "y"]
        },
        { role: "partner", es: "Qué práctico. ¿Dónde comes al mediodía?", en: "Handy. Where do you eat at midday?" },
        {
          role: "user",
          prompt: "Say you usually eat in the cafeteria, and sometimes you bring food from home.",
          hint: "Normalmente como en la cafetería. A veces traigo comida de casa.",
          answers: [
            "Normalmente como en la cafetería. A veces traigo comida de casa.",
            "Como en la cafetería. A veces traigo comida de casa.",
            "Suelo comer en la cafetería, y a veces traigo comida de casa."
          ],
          bank: ["Normalmente", "como", "en", "la", "cafetería", "A", "veces", "traigo", "comida", "de", "casa", "Suelo", "comer", "y"]
        },
        { role: "partner", es: "Por la noche, ¿estudias o sales?", en: "In the evening, do you study or go out?" },
        {
          role: "user",
          prompt: "Say you study for a while, then you cook dinner and go to bed around eleven.",
          hint: "Estudio un rato, luego cocino la cena y me acuesto sobre las once.",
          answers: [
            "Estudio un rato, luego cocino la cena y me acuesto sobre las once.",
            "Estudio un rato, después cocino y me acuesto a las once.",
            "Estudio un rato, luego ceno y me acuesto sobre las once."
          ],
          bank: ["Estudio", "un", "rato", "luego", "después", "cocino", "la", "cena", "ceno", "y", "me", "acuesto", "sobre", "a", "las", "once"]
        },
        { role: "partner", es: "Suena a un día completo. ¡Que descanses!", en: "Sounds like a full day. Rest well!" }
      ]
    },
    {
      id: "help",
      title: "Asking for Help",
      kicker: "Calle · Gran Vía",
      blurb: "Get unstuck in the city: ask for directions, check you understood, and thank someone politely.",
      partner: "Viandante",
      turns: [
        { role: "partner", es: "Perdona, ¿necesitas ayuda? Pareces un poco perdido.", en: "Excuse me, do you need help? You look a little lost." },
        {
          role: "user",
          prompt: "Say excuse me, you are looking for the Sol metro station.",
          hint: "Perdone / Perdona… Estoy buscando la estación de metro de Sol.",
          answers: [
            "Perdona, estoy buscando la estación de metro de Sol.",
            "Perdone, estoy buscando la estación de metro de Sol.",
            "Disculpe, busco la estación de Sol.",
            "Perdona, ¿dónde está la estación de metro de Sol?"
          ],
          bank: ["Perdona", "Perdone", "Disculpe", "estoy", "buscando", "busco", "la", "estación", "de", "metro", "Sol", "dónde", "está"]
        },
        { role: "partner", es: "Está cerca. Sigue todo recto y luego gira a la derecha.", en: "It’s nearby. Go straight ahead and then turn right." },
        {
          role: "user",
          prompt: "Ask them to speak more slowly, please. You are still learning.",
          hint: "¿Puede hablar más despacio, por favor? Todavía estoy aprendiendo.",
          answers: [
            "¿Puede hablar más despacio, por favor? Todavía estoy aprendiendo.",
            "¿Puedes hablar más despacio, por favor? Estoy aprendiendo español.",
            "Más despacio, por favor. Todavía estoy aprendiendo.",
            "¿Podría hablar más despacio, por favor?"
          ],
          bank: ["Puede", "Puedes", "Podría", "hablar", "más", "despacio", "por", "favor", "Todavía", "estoy", "aprendiendo", "español", "Más"]
        },
        { role: "partner", es: "Claro. Todo recto… y a la derecha. ¿Lo ves? El cartel rojo.", en: "Of course. Straight ahead… and to the right. See it? The red sign." },
        {
          role: "user",
          prompt: "Say you understand now, and ask if it is far on foot.",
          hint: "Ahora lo entiendo. ¿Está lejos a pie?",
          answers: [
            "Ahora lo entiendo. ¿Está lejos a pie?",
            "Ahora entiendo. ¿Está lejos andando?",
            "Ya lo entiendo. ¿Está lejos a pie?",
            "Vale, ahora lo entiendo. ¿Está lejos a pie?"
          ],
          bank: ["Ahora", "Ya", "Vale", "lo", "entiendo", "entiendo", "Está", "lejos", "a", "pie", "andando"]
        },
        { role: "partner", es: "No, unos cinco minutos. ¿Vas solo al centro?", en: "No, about five minutes. Are you going downtown alone?" },
        {
          role: "user",
          prompt: "Say yes, and ask if this street is safe at night.",
          hint: "Sí. ¿Esta calle es segura por la noche?",
          answers: [
            "Sí. ¿Esta calle es segura por la noche?",
            "Sí, voy solo. ¿Esta calle es segura de noche?",
            "Sí. ¿Es segura esta calle por la noche?"
          ],
          bank: ["Sí", "voy", "solo", "Esta", "calle", "es", "segura", "por", "la", "noche", "de"]
        },
        { role: "partner", es: "Sí, hay mucha gente. Si te pierdes otra vez, pregunta en una farmacia.", en: "Yes, there are lots of people. If you get lost again, ask in a pharmacy." },
        {
          role: "user",
          prompt: "Thank them very much and say they have been very kind.",
          hint: "Muchas gracias. Ha sido muy amable.",
          answers: [
            "Muchas gracias. Ha sido muy amable.",
            "Muchas gracias, muy amable.",
            "Muchísimas gracias. Ha sido usted muy amable.",
            "Gracias. Ha sido muy amable."
          ],
          bank: ["Muchas", "Muchísimas", "gracias", "Gracias", "Ha", "sido", "muy", "amable", "usted"]
        },
        { role: "partner", es: "De nada. ¡Que disfrutes Madrid!", en: "You’re welcome. Enjoy Madrid!" }
      ]
    }
  ];

  var sentences = [
    { id: "s01", level: "beginner", en: "Hello, my name is Warren.", answers: ["Hola, me llamo Warren.", "Hola, soy Warren."], hint: "me llamo / soy", bank: ["Hola", "me", "llamo", "Warren", "soy"], tip: "Me llamo is the everyday way to give your name." },
    { id: "s02", level: "beginner", en: "I am from Pennsylvania.", answers: ["Soy de Pennsylvania.", "Soy de Pensilvania."], hint: "Soy de…", bank: ["Soy", "de", "Pennsylvania", "Pensilvania"], tip: "Origin uses ser, not estar." },
    { id: "s03", level: "beginner", en: "Nice to meet you.", answers: ["Encantado de conocerte.", "Encantada de conocerte.", "Mucho gusto.", "Encantado.", "Encantada."], hint: "Encantado/a de conocerte", bank: ["Encantado", "Encantada", "de", "conocerte", "Mucho", "gusto"] },
    { id: "s04", level: "beginner", en: "How are you?", answers: ["¿Cómo estás?", "¿Qué tal?", "¿Cómo está usted?"], hint: "¿Cómo estás? / ¿Qué tal?", bank: ["Cómo", "estás", "Qué", "tal", "está", "usted"] },
    { id: "s05", level: "beginner", en: "I am a student.", answers: ["Soy estudiante.", "Soy un estudiante.", "Soy una estudiante."], hint: "Soy estudiante", bank: ["Soy", "estudiante", "un", "una"], tip: "Spanish often drops the article with professions: soy estudiante." },
    { id: "s06", level: "beginner", en: "I speak a little Spanish.", answers: ["Hablo un poco de español.", "Hablo un poco español."], hint: "Hablo un poco de…", bank: ["Hablo", "un", "poco", "de", "español"] },
    { id: "s07", level: "beginner", en: "I don’t understand.", answers: ["No entiendo.", "No comprendo."], hint: "No entiendo", bank: ["No", "entiendo", "comprendo"] },
    { id: "s08", level: "beginner", en: "Can you repeat that, please?", answers: ["¿Puede repetir, por favor?", "¿Puedes repetir, por favor?", "¿Puede repetirlo, por favor?", "¿Puedes repetirlo, por favor?"], hint: "¿Puede/Puedes repetir…?", bank: ["Puede", "Puedes", "repetir", "repetirlo", "por", "favor"] },
    { id: "s09", level: "beginner", en: "Where is the bathroom?", answers: ["¿Dónde está el baño?", "¿Dónde está el servicio?", "¿Dónde están los servicios?"], hint: "¿Dónde está…?", bank: ["Dónde", "está", "están", "el", "baño", "servicio", "los", "servicios"], tip: "Location uses estar: ¿Dónde está…?" },
    { id: "s10", level: "beginner", en: "I would like a coffee, please.", answers: ["Quisiera un café, por favor.", "Quiero un café, por favor.", "Me gustaría un café, por favor.", "Un café, por favor."], hint: "Quisiera / Quiero un café", bank: ["Quisiera", "Quiero", "Me", "gustaría", "un", "café", "por", "favor"] },
    { id: "s11", level: "beginner", en: "The bill, please.", answers: ["La cuenta, por favor."], hint: "la cuenta", bank: ["La", "cuenta", "por", "favor"], tip: "In Spain you ask for la cuenta, not el cheque." },
    { id: "s12", level: "beginner", en: "Thank you very much.", answers: ["Muchas gracias.", "Muchísimas gracias."], hint: "Muchas gracias", bank: ["Muchas", "Muchísimas", "gracias"] },
    { id: "s13", level: "beginner", en: "You’re welcome.", answers: ["De nada.", "No hay de qué."], hint: "De nada", bank: ["De", "nada", "No", "hay", "qué"] },
    { id: "s14", level: "beginner", en: "See you tomorrow.", answers: ["Hasta mañana.", "Nos vemos mañana."], hint: "Hasta mañana", bank: ["Hasta", "mañana", "Nos", "vemos"] },
    { id: "s15", level: "beginner", en: "I live in Madrid.", answers: ["Vivo en Madrid."], hint: "Vivo en…", bank: ["Vivo", "en", "Madrid"] },
    { id: "s16", level: "beginner", en: "I have two brothers.", answers: ["Tengo dos hermanos."], hint: "Tengo…", bank: ["Tengo", "dos", "hermanos"] },
    { id: "s17", level: "beginner", en: "She is my friend.", answers: ["Ella es mi amiga.", "Es mi amiga."], hint: "es mi amiga", bank: ["Ella", "es", "mi", "amiga", "amigo"], tip: "Friend agrees in gender: amigo / amiga." },
    { id: "s18", level: "beginner", en: "We are tired.", answers: ["Estamos cansados.", "Estamos cansadas."], hint: "Estamos cansados/as", bank: ["Estamos", "cansados", "cansadas", "Somos"], tip: "Feelings use estar: estamos cansados." },
    { id: "s19", level: "beginner", en: "Today is Monday.", answers: ["Hoy es lunes."], hint: "Hoy es…", bank: ["Hoy", "es", "está", "lunes"], tip: "Days and identity use ser: hoy es lunes." },
    { id: "s20", level: "beginner", en: "I get up at eight.", answers: ["Me levanto a las ocho.", "Me levanto a las 8."], hint: "Me levanto a las…", bank: ["Me", "levanto", "a", "las", "ocho"] },
    { id: "s21", level: "intermediate", en: "I have been studying Spanish for three months.", answers: ["Estudio español desde hace tres meses.", "Llevo tres meses estudiando español.", "Hace tres meses que estudio español."], hint: "desde hace / llevo… estudiando", bank: ["Estudio", "español", "desde", "hace", "tres", "meses", "Llevo", "estudiando", "que"] },
    { id: "s22", level: "intermediate", en: "Yesterday I went to the Prado Museum.", answers: ["Ayer fui al Museo del Prado.", "Ayer fui al Prado."], hint: "fui al…", bank: ["Ayer", "fui", "al", "Museo", "del", "Prado"] },
    { id: "s23", level: "intermediate", en: "If it rains, we will stay at home.", answers: ["Si llueve, nos quedamos en casa.", "Si llueve, nos quedaremos en casa."], hint: "Si llueve…", bank: ["Si", "llueve", "nos", "quedamos", "quedaremos", "en", "casa"] },
    { id: "s24", level: "intermediate", en: "Can I pay by card?", answers: ["¿Puedo pagar con tarjeta?", "¿Se puede pagar con tarjeta?"], hint: "pagar con tarjeta", bank: ["Puedo", "Se", "puede", "pagar", "con", "tarjeta"] },
    { id: "s25", level: "intermediate", en: "I need a ticket to Atocha.", answers: ["Necesito un billete a Atocha.", "Necesito un billete para Atocha."], hint: "un billete", bank: ["Necesito", "un", "billete", "boleto", "a", "para", "Atocha"], tip: "In Spain a ticket is un billete, not un boleto." },
    { id: "s26", level: "intermediate", en: "The museum is closed on Mondays.", answers: ["El museo está cerrado los lunes.", "El museo cierra los lunes."], hint: "está cerrado", bank: ["El", "museo", "está", "es", "cerrado", "cierra", "los", "lunes"] },
    { id: "s27", level: "intermediate", en: "I like this neighborhood a lot.", answers: ["Me gusta mucho este barrio.", "Este barrio me gusta mucho."], hint: "Me gusta…", bank: ["Me", "gusta", "mucho", "este", "barrio"] },
    { id: "s28", level: "intermediate", en: "Could you help me, please?", answers: ["¿Puede ayudarme, por favor?", "¿Puedes ayudarme, por favor?", "¿Me puede ayudar, por favor?", "¿Me puedes ayudar, por favor?"], hint: "¿Puede ayudarme…?", bank: ["Puede", "Puedes", "ayudarme", "Me", "ayudar", "por", "favor"] },
    { id: "s29", level: "intermediate", en: "I am looking for a pharmacy.", answers: ["Estoy buscando una farmacia.", "Busco una farmacia."], hint: "Busco / Estoy buscando", bank: ["Estoy", "buscando", "Busco", "una", "farmacia"] },
    { id: "s30", level: "intermediate", en: "Turn left at the traffic light.", answers: ["Gira a la izquierda en el semáforo.", "Gire a la izquierda en el semáforo."], hint: "a la izquierda", bank: ["Gira", "Gire", "a", "la", "izquierda", "derecha", "en", "el", "semáforo"] },
    { id: "s31", level: "intermediate", en: "This table is reserved.", answers: ["Esta mesa está reservada."], hint: "está reservada", bank: ["Esta", "mesa", "está", "es", "reservada", "reservado"], tip: "A current state uses estar: está reservada." },
    { id: "s32", level: "intermediate", en: "I would like to try the potato omelette.", answers: ["Me gustaría probar la tortilla de patatas.", "Quisiera probar la tortilla de patatas.", "Quiero probar la tortilla."], hint: "Me gustaría probar…", bank: ["Me", "gustaría", "Quisiera", "Quiero", "probar", "la", "tortilla", "de", "patatas"] },
    { id: "s33", level: "intermediate", en: "We meet at seven in the evening.", answers: ["Quedamos a las siete de la tarde.", "Nos vemos a las siete de la tarde."], hint: "Quedamos a las…", bank: ["Quedamos", "Nos", "vemos", "a", "las", "siete", "de", "la", "tarde"] },
    { id: "s34", level: "intermediate", en: "My phone has no battery.", answers: ["Mi móvil no tiene batería.", "No tengo batería en el móvil.", "El móvil se ha quedado sin batería."], hint: "el móvil", bank: ["Mi", "móvil", "celular", "no", "tiene", "batería", "tengo", "en", "el"], tip: "In Spain people say el móvil, not el celular." },
    { id: "s35", level: "intermediate", en: "Is there a supermarket nearby?", answers: ["¿Hay un supermercado cerca?", "¿Hay algún supermercado cerca?"], hint: "¿Hay… cerca?", bank: ["Hay", "un", "algún", "supermercado", "cerca"] },
    { id: "s36", level: "intermediate", en: "I don’t eat meat.", answers: ["No como carne.", "No como carne, soy vegetariano.", "No como carne, soy vegetariana."], hint: "No como carne", bank: ["No", "como", "carne", "soy", "vegetariano", "vegetariana"] },
    { id: "s37", level: "intermediate", en: "The train leaves at half past nine.", answers: ["El tren sale a las nueve y media.", "El tren sale a las 9:30."], hint: "sale a las…", bank: ["El", "tren", "sale", "a", "las", "nueve", "y", "media"] },
    { id: "s38", level: "intermediate", en: "I forgot my keys.", answers: ["Se me olvidaron las llaves.", "Olvidé las llaves.", "He olvidado las llaves."], hint: "Se me olvidaron…", bank: ["Se", "me", "olvidaron", "Olvidé", "He", "olvidado", "las", "llaves"] },
    { id: "s39", level: "intermediate", en: "What do you recommend?", answers: ["¿Qué me recomienda?", "¿Qué me recomiendas?", "¿Qué recomienda?"], hint: "¿Qué me recomienda?", bank: ["Qué", "me", "recomienda", "recomiendas"] },
    { id: "s40", level: "intermediate", en: "It was a pleasure talking with you.", answers: ["Ha sido un placer hablar contigo.", "Fue un placer hablar contigo.", "Ha sido un placer hablar con usted."], hint: "Ha sido un placer…", bank: ["Ha", "sido", "Fue", "un", "placer", "hablar", "contigo", "con", "usted"] },
    { id: "s41", level: "beginner", en: "Good morning, how are you?", answers: ["Buenos días, ¿cómo estás?", "Buenos días, ¿qué tal?", "Buenos días, ¿cómo está usted?"], hint: "Buenos días", bank: ["Buenos", "días", "cómo", "estás", "qué", "tal", "está", "usted"] },
    { id: "s42", level: "beginner", en: "I am learning Spanish.", answers: ["Estoy aprendiendo español.", "Aprendo español."], hint: "Estoy aprendiendo…", bank: ["Estoy", "aprendiendo", "Aprendo", "español"] },
    { id: "s43", level: "intermediate", en: "Please speak more slowly.", answers: ["Por favor, hable más despacio.", "Por favor, habla más despacio.", "Más despacio, por favor."], hint: "más despacio", bank: ["Por", "favor", "hable", "habla", "más", "despacio"] },
    { id: "s44", level: "intermediate", en: "I have a reservation under Daisey.", answers: ["Tengo una reserva a nombre de Daisey.", "Tengo una reserva, Daisey."], hint: "una reserva a nombre de…", bank: ["Tengo", "una", "reserva", "a", "nombre", "de", "Daisey"] },
    { id: "s45", level: "intermediate", en: "The white house is next to the park.", answers: ["La casa blanca está al lado del parque.", "La casa blanca está junto al parque."], hint: "adjective after the noun", bank: ["La", "casa", "blanca", "está", "al", "lado", "del", "parque", "junto"], tip: "Adjectives usually follow the noun: la casa blanca." },
    { id: "s46", level: "beginner", en: "I want a glass of water.", answers: ["Quiero un vaso de agua.", "Un vaso de agua, por favor."], hint: "un vaso de agua", bank: ["Quiero", "un", "vaso", "de", "agua", "por", "favor"] },
    { id: "s47", level: "intermediate", en: "We are going to the park this afternoon.", answers: ["Vamos al parque esta tarde.", "Vamos a ir al parque esta tarde."], hint: "Vamos al…", bank: ["Vamos", "a", "ir", "al", "parque", "esta", "tarde"] },
    { id: "s48", level: "intermediate", en: "Sorry, I arrived late.", answers: ["Perdona, llegué tarde.", "Perdón, llegué tarde.", "Lo siento, llegué tarde."], hint: "llegué tarde", bank: ["Perdona", "Perdón", "Lo", "siento", "llegué", "tarde"] }
  ];

  var madrid = [
    { id: "m01", cat: "polite", es: "Perdona, ¿me ayudas?", en: "Excuse me, can you help me?", say: "pehr-DOH-nah, meh ah-YOO-dahs", note: "Perdona is the everyday tú form. With a stranger or older person, use perdone." },
    { id: "m02", cat: "polite", es: "Perdone, ¿qué hora es?", en: "Excuse me, what time is it?", say: "pehr-DOH-neh, keh OH-rah ehs", note: "Perdone is the polite usted form. Madrileños use it with staff, older people, and anyone you don’t know well." },
    { id: "m03", cat: "polite", es: "Vale, gracias.", en: "Okay, thanks.", say: "BAH-leh, GRAH-thyahs", note: "Vale is Spain’s all-purpose “okay.” In Madrid you’ll hear it constantly. Latin America more often says ok or está bien." },
    { id: "m04", cat: "polite", es: "Muchas gracias, muy amable.", en: "Thank you very much, that’s very kind.", say: "MOO-chahs GRAH-thyahs, mwee ah-MAH-bleh", note: "A warm closer after someone gives directions or holds a door." },
    { id: "m05", cat: "polite", es: "Con permiso.", en: "Excuse me (passing through).", say: "kohn pehr-MEE-soh", note: "Say this when you need to squeeze past someone on the Metro or in a crowded bar." },
    { id: "m06", cat: "polite", es: "¿Me puede ayudar, por favor?", en: "Could you help me, please?", say: "meh PWEH-deh ah-yoo-DAHR, pohr fah-BOHR", note: "Usted keeps the request polite with staff and strangers." },
    { id: "m07", cat: "cafe", es: "Un café con leche, por favor.", en: "A coffee with milk, please.", say: "oon kah-FEH kohn LEH-cheh", note: "In a Madrid café this is the default milky coffee. Un cortado is a smaller coffee with a dash of milk." },
    { id: "m08", cat: "cafe", es: "¿Me pone un cortado?", en: "Could I get a cortado?", say: "meh POH-neh oon kohr-TAH-doh", note: "¿Me pone…? is classic bar Spanish in Spain: literally “will you put me…?”" },
    { id: "m09", cat: "cafe", es: "Para tomar aquí.", en: "To have here.", say: "PAH-rah toh-MAHR ah-KEE", note: "Staff may ask para tomar o para llevar. Aquí means you’ll drink it in the café." },
    { id: "m10", cat: "cafe", es: "Para llevar, por favor.", en: "To go, please.", say: "PAH-rah yeh-BAHR", note: "Llevar is “to take away.” You’ll hear this at bakeries and coffee counters." },
    { id: "m11", cat: "cafe", es: "¿Tienen leche de avena?", en: "Do you have oat milk?", say: "TYEH-nehn LEH-cheh deh ah-BEH-nah", note: "Specialty cafés in Malasaña and Chamberí usually do; a traditional bar may only have regular milk." },
    { id: "m12", cat: "cafe", es: "La cuenta, por favor.", en: "The bill, please.", say: "lah KWEHN-tah", note: "Ask for la cuenta when you are ready. In many bars you pay at the end, not when you order." },
    { id: "m13", cat: "metro", es: "Un billete sencillo, por favor.", en: "A single ticket, please.", say: "oon bee-YEH-teh sehn-SEE-yoh", note: "In Spain a ticket is un billete. Sencillo is a one-way ride. Many locals now tap a bank card at the gate." },
    { id: "m14", cat: "metro", es: "¿Esta línea va a Sol?", en: "Does this line go to Sol?", say: "EHS-tah LEE-neh-ah bah ah sohl", note: "Sol is the hub of Metro Madrid. Check the platform screens for the destination, not just the line number." },
    { id: "m15", cat: "metro", es: "¿Dónde hago transbordo?", en: "Where do I change trains?", say: "DOHN-deh AH-goh trahns-BOHR-doh", note: "Transbordo is the Spain word for a transfer. Follow the white signs inside the station." },
    { id: "m16", cat: "metro", es: "Me bajo en la próxima.", en: "I’m getting off at the next stop.", say: "meh BAH-hoh ehn lah PROHK-see-mah", note: "Useful on a packed carriage so people can let you through." },
    { id: "m17", cat: "metro", es: "¿Está lejos andando?", en: "Is it far on foot?", say: "ehs-TAH LEH-hohs ahn-DAHN-doh", note: "Madrid is walkable. Andando and a pie both mean on foot." },
    { id: "m18", cat: "metro", es: "He perdido la parada.", en: "I missed my stop.", say: "eh pehr-DEE-doh lah pah-RAH-dah", note: "Stay calm: get off at the next station and come back one stop, or ask at the booth." },
    { id: "m19", cat: "tapas", es: "¿Qué tapas hay hoy?", en: "What tapas do you have today?", say: "keh TAH-pahs eye oy", note: "The chalkboard changes daily. Asking this is more natural than reading a long tourist menu." },
    { id: "m20", cat: "tapas", es: "Una caña y unas bravas, por favor.", en: "A small beer and some spicy potatoes, please.", say: "OO-nah KAH-nyah ee OO-nahs BRAH-bahs", note: "A caña is a small draft beer, the classic Madrid order. Bravas are fried potatoes with spicy sauce." },
    { id: "m21", cat: "tapas", es: "¿La tortilla es de hoy?", en: "Is the omelette from today?", say: "lah tohr-TEE-yah ehs deh oy", note: "Tortilla in Spain means potato omelette, not a Mexican tortilla. People have strong opinions about onion." },
    { id: "m22", cat: "tapas", es: "Para picar, ¿qué nos recomienda?", en: "What do you recommend for sharing?", say: "PAH-rah pee-KAHR, keh nohs reh-koh-MYEHN-dah", note: "Picar means to nibble. Tapas are often shared in the middle of the table." },
    { id: "m23", cat: "tapas", es: "Está riquísimo.", en: "This is delicious.", say: "ehs-TAH ree-KEE-see-moh", note: "Use estar for how food tastes right now: está bueno, está riquísimo." },
    { id: "m24", cat: "tapas", es: "¿Nos pone otra ración?", en: "Could you bring us another portion?", say: "nohs POH-neh OH-trah rah-THYOHN", note: "A ración is a larger plate than a tapa. Sharing one ración is very Madrid." },
    { id: "m25", cat: "shopping", es: "¿Cuánto cuesta esto?", en: "How much does this cost?", say: "KWAHN-toh KWEHS-tah EHS-toh", note: "At El Rastro and small shops this is the natural question. Prices are usually fixed in stores." },
    { id: "m26", cat: "shopping", es: "Solo estoy mirando, gracias.", en: "I’m just looking, thanks.", say: "SOH-loh ehs-TOY mee-RAHN-doh", note: "A polite way to browse without pressure, especially in boutiques." },
    { id: "m27", cat: "shopping", es: "¿Puedo pagar con tarjeta?", en: "Can I pay by card?", say: "PWEH-doh pah-GAHR kohn tahr-HEH-tah", note: "Cards are widely accepted, but some market stalls and tiny bars still prefer cash." },
    { id: "m28", cat: "shopping", es: "¿Tiene una talla más grande?", en: "Do you have a larger size?", say: "TYEH-neh OO-nah TAH-yah mahs GRAHN-deh", note: "Talla is clothing size. For shoes, ask for un número más grande." },
    { id: "m29", cat: "shopping", es: "Me lo llevo.", en: "I’ll take it.", say: "meh loh YEH-boh", note: "The everyday way to say you’ll buy something after trying it or looking it over." },
    { id: "m30", cat: "shopping", es: "¿Hay rebajas?", en: "Is there a sale?", say: "eye reh-BAH-hahs", note: "Rebajas are the official sale seasons, especially January and July. Outside those weeks, prices stay put." },
    { id: "m31", cat: "polite", es: "¿Vosotros de dónde sois?", en: "Where are you all from?", say: "boh-SOH-trohs deh DOHN-deh soys", note: "Spain uses vosotros for a group of friends. Latin America uses ustedes. Both are understood in Madrid." },
    { id: "m32", cat: "cafe", es: "¿Me pone un vaso de agua?", en: "Could I have a glass of water?", say: "meh POH-neh oon BAH-soh deh AH-gwah", note: "Tap water is fine to ask for. Un vaso de agua is normal with coffee; you usually don’t need to buy a bottle." }
  ];

  var madridCategories = [
    { id: "all", label: "All phrases" },
    { id: "polite", label: "Polite phrases" },
    { id: "cafe", label: "Café" },
    { id: "metro", label: "Metro" },
    { id: "tapas", label: "Tapas" },
    { id: "shopping", label: "Shopping" }
  ];

  return {
    conversations: conversations,
    sentences: sentences,
    madrid: madrid,
    madridCategories: madridCategories
  };
});
