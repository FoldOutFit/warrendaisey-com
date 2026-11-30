/* style2 gallery — curved hallway, scroll walks forward */
(function () {
  "use strict";

  const ASSET = "assets/";

  const WORKS = [
    // —— Events ——
    {
      id: "ev-rally",
      section: "events",
      title: "APSCUF “Affordable College Now!” rally",
      date: "September 28",
      place: "Pennsylvania Capitol",
      line: "Interviewed twice and appeared on TV at the rally.",
      image: "events-apscuf-rally.webp",
      alt: "Warren Daisey at the Affordable College Now rally, holding a sign with other attendees in front of the Pennsylvania Capitol."
    },
    {
      id: "ev-gruber",
      section: "events",
      title: "Health Care Reform lecture",
      date: "",
      place: "Zeigler College of Business",
      line: "With Dr. Jonathan Gruber.",
      image: "events-gruber-lecture.webp",
      alt: "Warren Daisey standing with Dr. Jonathan Gruber after the Health Care Reform lecture."
    },
    {
      id: "ev-pa-state",
      section: "events",
      title: "Pennsylvania State Speech & Debate Championship",
      date: "2026",
      place: "Pennsylvania",
      line: "Fourth place in Poetry, Dramatic Interp, Prose, and Declamation.",
      image: "events-pa-state-speech.webp",
      alt: "Warren Daisey with teammates at the Pennsylvania State Speech & Debate Championship."
    },
    {
      id: "ev-wilkes",
      section: "events",
      title: "Wilkes University tournament",
      date: "2026",
      place: "Wilkes University",
      line: "First place in Prose, with placements in Declamation, Impromptu, and Poetry.",
      image: "events-wilkes-forensics.webp",
      alt: "Warren Daisey with the Bloomsburg Forensics team at the Wilkes University tournament."
    },
    {
      id: "ev-sunrise",
      section: "events",
      title: "Sunrise Movement",
      date: "January 2025–Present",
      place: "",
      line: "Logistics Coordinator — climate rallies and workshops for 100+ people.",
      image: "events-sunrise.webp",
      alt: "Warren Daisey wearing a Sunrise Movement shirt at an outdoor gathering."
    },
    {
      id: "ev-fbi",
      section: "events",
      title: "FBI New York Field Office visit",
      date: "",
      place: "New York",
      line: "A visit with Pi Sigma Epsilon.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },

    // —— Presenting ——
    {
      id: "pr-fof-poster",
      section: "presenting",
      title: "Fold-Out-Fit at Topics That Matter",
      date: "April 2026",
      place: "Frederick Douglass Institute",
      line: "Group-presented a Fold-Out-Fit poster.",
      image: "presenting-foldoutfit-poster.webp",
      alt: "Warren Daisey standing with a Fold-Out-Fit poster at the Topics That Matter session."
    },
    {
      id: "pr-crs",
      section: "presenting",
      title: "CRS Collegiate Challenge",
      date: "Spring 2026",
      place: "Alzheimer’s Association, DeSales University",
      line: "Second Place Best Presenter.",
      image: "presenting-crs-desales.webp",
      alt: "Warren Daisey at DeSales University for the CRS Collegiate Challenge."
    },
    {
      id: "pr-queer-joy",
      section: "presenting",
      title: "Speak Out Panel “Queer Joy”",
      date: "2026",
      place: "LGBTQA Resource Center, Commonwealth University",
      line: "Panelist.",
      image: "presenting-queer-joy.webp",
      alt: "Warren Daisey with fellow panelists at the Queer Joy Speak Out Panel."
    },
    {
      id: "pr-bent",
      section: "presenting",
      title: "Interviewed about mentor Bill Bent",
      date: "2026",
      place: "",
      line: "On camera, speaking about his mentor.",
      image: "presenting-bill-bent-interview.webp",
      alt: "Warren Daisey being interviewed on camera about his mentor, Bill Bent."
    },
    {
      id: "pr-money101",
      section: "presenting",
      title: "Money 101: The Financial Playbook Every College Student Needs",
      date: "October 28, 2026",
      place: "2026 PASSHE Summit Student Track, Kutztown University",
      line: "A personal finance workshop for college students.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },
    {
      id: "pr-honors",
      section: "presenting",
      title: "Honors College Speak Out Panel",
      date: "October 14, 2026",
      place: "Gender & Sexuality Resource Center, Commonwealth University",
      line: "Panelist.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },
    {
      id: "pr-alumni",
      section: "presenting",
      title: "Alumni Awards Ceremony",
      date: "2026",
      place: "Commonwealth University–Bloomsburg",
      line: "Spoke about Volunteer of the Year honoree Bill Bent ’83.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },
    {
      id: "pr-passhe-2025",
      section: "presenting",
      title: "Unleash Your Uniqueness: Standing Out in a Sea of Sameness",
      date: "October 29–30, 2025",
      place: "PASSHE Summit 2025",
      line: "A personal branding talk.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },
    {
      id: "pr-parenting",
      section: "presenting",
      title: "Parenting with Pride",
      date: "2025",
      place: "",
      line: "Panel with his mom, Sari Daisey.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },
    {
      id: "pr-forensics",
      section: "presenting",
      title: "Bloomsburg Forensics Team",
      date: "September 2024–Present",
      place: "Speech & debate",
      line: "Competes in impromptu, informative, persuasive, prose, poetry, declamation, and parliamentary debate.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },

    // —— Inventions ——
    {
      id: "inv-01",
      section: "inventions",
      no: "No. 01",
      title: "Fold-Out-Fit",
      date: "Patent pending",
      place: "U.S. provisional 64/189,208",
      line: "A carry bag that unfolds into hanging shelves.",
      image: "foldoutfit-open.webp",
      alt: "Fold-Out-Fit prototype, open and hanging, showing three shelves.",
      gallery: [
        { src: "foldoutfit-open.webp", alt: "Fold-Out-Fit prototype open, front view, hanging in a stall." },
        { src: "foldoutfit-open-side.webp", alt: "Fold-Out-Fit prototype open, side view." },
        { src: "foldoutfit-closed.webp", alt: "Fold-Out-Fit prototype closed and hanging from a hook." }
      ]
    },
    { id: "inv-02", section: "inventions", no: "No. 02", title: "Always Heel", line: "Customizable heels with swappable uppers.", empty: "concept" },
    { id: "inv-03", section: "inventions", no: "No. 03", title: "Crib Sleep Wrap", line: "A safer-sleep baby product.", empty: "concept" },
    { id: "inv-04", section: "inventions", no: "No. 04", title: "Pride", line: "A professional dating and community app.", empty: "concept" },
    { id: "inv-05", section: "inventions", no: "No. 05", title: "Dan Knorr Assistant", line: "A calendar, task and email time manager app.", empty: "concept" },
    { id: "inv-06", section: "inventions", no: "No. 06", title: "Linked RGB Room Lights", empty: "concept" },
    { id: "inv-07", section: "inventions", no: "No. 07", title: "Retractable Jump Rope", line: "Tangle-free and portable.", empty: "concept" },
    { id: "inv-08", section: "inventions", no: "No. 08", title: "One-Crack Egg Maker", line: "Easy hard-boiled eggs.", empty: "concept" },
    { id: "inv-09", section: "inventions", no: "No. 09", title: "Fine-Needle Safety Pin", empty: "concept" },
    { id: "inv-10", section: "inventions", no: "No. 10", title: "All-in-One Microwave Bowl", empty: "concept" },
    { id: "inv-11", section: "inventions", no: "No. 11", title: "Buttonless Shower Earbuds", empty: "concept" },
    { id: "inv-12", section: "inventions", no: "No. 12", title: "Easy Bed Maker", empty: "concept" },
    { id: "inv-13", section: "inventions", no: "No. 13", title: "Robot-to-Central Vacuum", empty: "concept" },
    { id: "inv-14", section: "inventions", no: "No. 14", title: "Smart Car Power Adapter", empty: "concept" },
    { id: "inv-15", section: "inventions", no: "No. 15", title: "Affordable Business Card Cutter", empty: "concept" },
    { id: "inv-16", section: "inventions", no: "No. 16", title: "Dorm Room Sink", empty: "concept" },

    // —— Awards ——
    {
      id: "aw-quick",
      section: "awards",
      title: "Quick Pitch Sales Challenge",
      date: "October 15, 2026",
      place: "Susquehanna University, Sigmund Weis School of Business",
      line: "First place (of 65) and $500, across four universities. Sponsored by Fastenal.",
      image: "awards-susquehanna-quick-pitch.webp",
      alt: "Warren Daisey and fellow competitors holding certificates under a Susquehanna University banner."
    },
    {
      id: "aw-husky",
      section: "awards",
      title: "Husky Dog Pound",
      date: "Spring 2026",
      place: "Commonwealth University",
      line: "First place and $3,500 awarded to Fold-Out-Fit.",
      image: "awards-husky-dog-pound.webp",
      alt: "Warren Daisey and others holding a large ceremonial check for first place at Husky Dog Pound."
    },
    {
      id: "aw-nest",
      section: "awards",
      title: "Nest Sales Summit",
      date: "April 2026",
      place: "Saint Joseph’s University",
      line: "First place. An interview-style pitch to corporate partners, with competitors from five universities.",
      empty: "plaque"
    },
    {
      id: "aw-fbla",
      section: "awards",
      title: "PA FBLA Collegiate State Leadership Conference",
      date: "2026",
      place: "Pennsylvania FBLA",
      line: "First place, Foundations of Selling; fourth place, Marketing & Sales Case Competition.",
      empty: "plaque"
    },
    {
      id: "aw-crs",
      section: "awards",
      title: "CRS Collegiate Challenge",
      date: "Spring 2026",
      place: "Alzheimer’s Association, DeSales University",
      line: "Second Place Best Presenter.",
      empty: "plaque"
    },
    {
      id: "aw-cintas",
      section: "awards",
      title: "Commonwealth University Sales Contest",
      date: "October 1–2, 2026",
      place: "Sponsored by Cintas",
      line: "Semi-finalist.",
      empty: "plaque"
    },
    {
      id: "aw-keystone-26",
      section: "awards",
      title: "Keystone Sales Challenge 2026",
      date: "October 2026",
      place: "Pi Sigma Epsilon",
      line: "Semi-finalist.",
      empty: "plaque"
    },
    {
      id: "aw-patti",
      section: "awards",
      title: "Patti Frieda Memorial Invitational",
      date: "November 6–7, 2026",
      place: "Shepherd University",
      line: "Second place, Persuasive Speaking; third place, Prose and Poetry Interpretation. Team first in sweepstakes.",
      empty: "plaque"
    },
    {
      id: "aw-mingus",
      section: "awards",
      title: "John B. Mingus Pan-Interp Award",
      date: "2026",
      place: "Florida Sun and Sand Speech & Debate",
      line: "Year-long excellence in Oral Interpretation, with additional placements in Informative, Declamation, Dramatic Interp, Pentathlon, Prose, Poetry, and Impromptu.",
      empty: "plaque"
    },
    {
      id: "aw-pa-state",
      section: "awards",
      title: "Pennsylvania State Speech & Debate Championship",
      date: "2026",
      place: "",
      line: "Fourth place in Poetry, Dramatic Interp, Prose, and Declamation.",
      empty: "plaque"
    },
    {
      id: "aw-wilkes",
      section: "awards",
      title: "Wilkes University tournament",
      date: "2026",
      place: "Wilkes University",
      line: "First place, Prose; second, Declamation; third, Impromptu; fifth, Poetry.",
      empty: "plaque"
    },
    {
      id: "aw-season",
      section: "awards",
      title: "Forensics season close",
      date: "",
      place: "Bloomsburg Forensics",
      line: "A season of speech and debate, medals in hand.",
      image: "awards-forensics-season-close.webp",
      alt: "Warren Daisey wearing medals at the forensics season close."
    },
    {
      id: "aw-plaque",
      section: "awards",
      title: "Speech & debate award",
      date: "",
      place: "",
      line: "",
      image: "awards-speech-debate-plaque.webp",
      alt: "Warren Daisey and a colleague holding a speech and debate award plaque."
    },
    {
      id: "aw-massanutten",
      section: "awards",
      title: "Informative Speaking, Massanutten VA tournament",
      date: "2025",
      place: "Massanutten, Virginia",
      line: "Year-long award for Informative Speaking.",
      empty: "plaque"
    },
    {
      id: "aw-nationals",
      section: "awards",
      title: "Informative Speaking, with national qualification",
      date: "2025",
      place: "",
      line: "First place, Informative Speaking, and qualified for nationals in multiple events.",
      empty: "plaque"
    },
    {
      id: "aw-t25-places",
      section: "awards",
      title: "Speech & debate tournament",
      date: "2025",
      place: "",
      line: "First place, Informative; second place, Impromptu; third place, Prose and Persuasive.",
      empty: "plaque"
    },
    {
      id: "aw-nfa",
      section: "awards",
      title: "NFA-format tournament",
      date: "2025",
      place: "",
      line: "Placed in Poetry. Fifteen schools competed.",
      empty: "plaque"
    },
    {
      id: "aw-keystone-25",
      section: "awards",
      title: "Keystone Sales Challenge 2025",
      date: "2025",
      place: "Pi Sigma Epsilon, sponsored by Sherwin-Williams",
      line: "Semifinalist, second in room.",
      empty: "plaque"
    },
    {
      id: "aw-cfa",
      section: "awards",
      title: "CFA Holiday Tournament",
      date: "2024",
      place: "",
      line: "First place, Impromptu; finalist in Prose, Poetry, and Persuasive. Team first overall.",
      empty: "plaque"
    },
    {
      id: "aw-duquesne",
      section: "awards",
      title: "Duquesne tournament",
      date: "2024",
      place: "",
      line: "Fourth place, Persuasive Speaking, at his first college tournament. Team second.",
      empty: "plaque"
    },
    {
      id: "aw-nsls",
      section: "awards",
      title: "National Society of Leadership and Success",
      date: "December 2025",
      place: "",
      line: "Initiation, and induction into three honor societies.",
      image: "awards-honor-societies.webp",
      alt: "Warren Daisey with peers at an honor society induction ceremony."
    },
    {
      id: "aw-duolingo",
      section: "awards",
      title: "Global Duolingo learners",
      date: "2025",
      place: "",
      line: "Top 5% of global Duolingo learners in 2025.",
      empty: "plaque"
    },
    {
      id: "aw-bent",
      section: "awards",
      title: "Bent Leadership Bootcamp",
      date: "April 2025",
      place: "William and Elizabeth Bent Bootcamp for Aspiring Leaders",
      line: "Program completion and leadership certification.",
      empty: "plaque"
    },
    {
      id: "aw-senator",
      section: "awards",
      title: "Outstanding Senator",
      date: "Fall 2024",
      place: "Community Government Association",
      line: "CGA Outstanding Senator. Dr. John J. Trathen student leadership scholarship.",
      empty: "plaque"
    },

    // —— Projects ——
    {
      id: "pj-fof",
      section: "projects",
      title: "Fold-Out-Fit",
      date: "January 2026–Present",
      place: "foldoutfit.com",
      line: "A patent-pending carry bag that unfolds into hanging shelves. Waitlist open at foldoutfit.com.",
      image: "project-foldoutfit-site.webp",
      alt: "The Fold-Out-Fit website on a computer screen.",
      href: "https://foldoutfit.com"
    },
    {
      id: "pj-morgan",
      section: "projects",
      title: "Morgan AI Sales Manager",
      date: "",
      place: "warrendaisey.info",
      line: "A demo of two AI sales coaches working together — call and email review, turned into coaching for managers.",
      image: "project-morgan.webp",
      alt: "The Morgan AI Sales Manager demo on a computer screen.",
      href: "https://warrendaisey.info"
    },
    {
      id: "pj-pridefit",
      section: "projects",
      title: "Sales tools at Pridefit",
      date: "February 2026–Present",
      place: "Sales and Technical Lead (Remote)",
      line: "Configured CRM and sales systems and coded 3 apps and websites that support the sales team, alongside running the pipeline from prospecting to close.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },
    {
      id: "pj-money",
      section: "projects",
      title: "Money 101",
      date: "October 2026",
      place: "Kutztown University",
      line: "The Financial Playbook Every College Student Needs — a personal finance workshop.",
      empty: "coming",
      emptyLabel: "Photo coming soon"
    },

    // —— Story ——
    {
      id: "st-portrait",
      section: "story",
      title: "Warren Daisey",
      date: "",
      place: "Bloomsburg, Pennsylvania",
      line: "A student at Commonwealth University–Bloomsburg pursuing a bachelor’s in Biomedical Science and Political Science, with a Pre-Law concentration and minors in Professional Sales and Black Studies. His goal is a career in biomedical sales.",
      image: "warren-portrait.webp",
      alt: "Portrait of Warren Daisey."
    }
  ];

  const SECTIONS = [
    { id: "entrance", label: "Entrance", wall: null, kicker: "" },
    { id: "events", label: "At the Events", wall: "Gallery I — At the Events", kicker: "Pictures from the rooms he has walked into" },
    { id: "presenting", label: "Presenting", wall: "Gallery II — Presenting", kicker: "At the lectern, the panel, and the poster session" },
    { id: "inventions", label: "Inventions", wall: "Gallery III — Inventions", kicker: "Sixteen pieces, numbered. Most still waiting on a photograph." },
    { id: "awards", label: "Awards", wall: "Gallery IV — Awards", kicker: "Sales, pitch, speech & debate, and leadership" },
    { id: "projects", label: "Projects", wall: "Gallery V — Projects", kicker: "Things he has built" },
    { id: "story", label: "Story", wall: "Gallery VI — Story", kicker: "The short version" },
    { id: "contact", label: "Let’s Connect", wall: "The Exit — Let’s Connect", kicker: "The gallery ends here, the conversation does not" }
  ];

  // Per-gallery room palettes. Materials are tinted procedural maps; fog/ambient
  // are applied from cameraT only so the vibe never depends on scroll speed.
  const ROOMS = {
    entrance: {
      wall: 0xefe4d0, floor: 0xc8a06a, floorKind: "wood",
      base: 0x4a2e18, crown: 0xd7c4a6, ceil: 0x4a4540,
      hemiSky: 0xfff6e8, hemiGround: 0x6a4a30, hemi: 1.7,
      amb: 0x9a8a74, ambI: 1.05,
      fog: 0x1c1612, fogNear: 16, fogFar: 44, bg: 0x0c0a08,
      light: 0xffe0b0, spot: 20, wash: 4.2,
      bulb: 0xffe8b0, beam: 0xffd9a0, beamOp: 0.08, fixture: 0x3a332c,
      exposure: 1.45,
      sign: { paper0: "#f6efe3", paper1: "#e6d8c2", ink: "#1c1712", rule: "#c4a574", kicker: "#8d6d3e", sub: "#4a4036" }
    },
    events: {
      wall: 0xc9a48a, floor: 0x6b3f28, floorKind: "wood",
      base: 0x3a2418, crown: 0xe0c4a8, ceil: 0x3a2c26,
      hemiSky: 0xffe8d0, hemiGround: 0x5a3020, hemi: 1.6,
      amb: 0x8a6a58, ambI: 1.0,
      fog: 0x221610, fogNear: 15, fogFar: 42, bg: 0x120c0a,
      light: 0xffd0a0, spot: 19, wash: 4.0,
      bulb: 0xffd9a8, beam: 0xffc090, beamOp: 0.09, fixture: 0x4a3020,
      exposure: 1.42,
      sign: { paper0: "#f3e4d4", paper1: "#e2c8b0", ink: "#2a1610", rule: "#b07850", kicker: "#8a4e30", sub: "#5a3828" }
    },
    presenting: {
      wall: 0x8a96a3, floor: 0x3d3a38, floorKind: "wood",
      base: 0x2a2c30, crown: 0xc5c8ce, ceil: 0x2a2e34,
      hemiSky: 0xe8eef4, hemiGround: 0x3a4048, hemi: 1.65,
      amb: 0x7a848e, ambI: 1.08,
      fog: 0x16181c, fogNear: 16, fogFar: 44, bg: 0x0a0c0e,
      light: 0xf0e8d8, spot: 21, wash: 4.4,
      bulb: 0xf4eee0, beam: 0xe8e0d0, beamOp: 0.07, fixture: 0x2c3036,
      exposure: 1.48,
      sign: { paper0: "#eef1f4", paper1: "#d5dbe2", ink: "#16181c", rule: "#8a96a3", kicker: "#4a5868", sub: "#3a4450" }
    },
    inventions: {
      wall: 0xb8b7b0, floor: 0x8a8c88, floorKind: "concrete",
      base: 0x5a5c58, crown: 0xd0d0cc, ceil: 0x4a4c4a,
      hemiSky: 0xe8ece8, hemiGround: 0x4a5048, hemi: 1.6,
      amb: 0x808882, ambI: 1.1,
      fog: 0x181a18, fogNear: 18, fogFar: 48, bg: 0x0c0e0c,
      light: 0xe8f0e8, spot: 18, wash: 3.8,
      bulb: 0xe4f0e8, beam: 0xd0e0d4, beamOp: 0.06, fixture: 0x3a3e3a,
      exposure: 1.4,
      sign: { paper0: "#e8eae6", paper1: "#d0d4ce", ink: "#1a1c1a", rule: "#6a7068", kicker: "#4a5a48", sub: "#3a4038" }
    },
    awards: {
      wall: 0x4a5c4c, floor: 0x3a2414, floorKind: "wood",
      base: 0x2a1a0c, crown: 0xc4a574, ceil: 0x1a1814,
      hemiSky: 0xffe8c8, hemiGround: 0x2a2010, hemi: 1.55,
      amb: 0x6a5a40, ambI: 1.0,
      fog: 0x12100c, fogNear: 14, fogFar: 40, bg: 0x080705,
      light: 0xffd090, spot: 22, wash: 4.6,
      bulb: 0xffe2a8, beam: 0xffd080, beamOp: 0.1, fixture: 0x3a2a14,
      exposure: 1.5,
      sign: { paper0: "#f3e6cc", paper1: "#dcc49a", ink: "#1a140c", rule: "#c4a574", kicker: "#7a5a28", sub: "#4a3a20" }
    },
    projects: {
      wall: 0xd4c4a8, floor: 0xc8b080, floorKind: "wood",
      base: 0x6a4a28, crown: 0xe8dcc4, ceil: 0x5a564c,
      hemiSky: 0xfff4e0, hemiGround: 0x5a4a30, hemi: 1.7,
      amb: 0x9a8c74, ambI: 1.08,
      fog: 0x1a1610, fogNear: 16, fogFar: 44, bg: 0x0e0c08,
      light: 0xffe8c0, spot: 20, wash: 4.3,
      bulb: 0xffefc8, beam: 0xffe4b0, beamOp: 0.08, fixture: 0x4a3a28,
      exposure: 1.46,
      sign: { paper0: "#f7f0e0", paper1: "#e4d6b8", ink: "#241c10", rule: "#b08a50", kicker: "#7a5a28", sub: "#5a4a30" }
    },
    story: {
      wall: 0xa89088, floor: 0x4a3028, floorKind: "carpet",
      base: 0x3a2420, crown: 0xd4c0b4, ceil: 0x3a3230,
      hemiSky: 0xffe4d4, hemiGround: 0x4a3028, hemi: 1.5,
      amb: 0x7a6058, ambI: 0.98,
      fog: 0x1a1210, fogNear: 13, fogFar: 38, bg: 0x0e0a08,
      light: 0xffc8a0, spot: 17, wash: 3.6,
      bulb: 0xffd4b0, beam: 0xffc090, beamOp: 0.09, fixture: 0x3a2824,
      exposure: 1.38,
      sign: { paper0: "#f4e6e0", paper1: "#e0ccc4", ink: "#2a1816", rule: "#a87870", kicker: "#7a4840", sub: "#5a3a36" }
    },
    contact: {
      wall: 0xe8e2d4, floor: 0xd0c8b4, floorKind: "stone",
      base: 0x8a8070, crown: 0xf2eee4, ceil: 0xe0dcd0,
      hemiSky: 0xf8f4ec, hemiGround: 0x6a6860, hemi: 1.8,
      amb: 0xb0aaa0, ambI: 1.15,
      fog: 0x1c1c1a, fogNear: 18, fogFar: 50, bg: 0x10100e,
      light: 0xfff6e8, spot: 22, wash: 5.0,
      bulb: 0xfffaf0, beam: 0xfff0d8, beamOp: 0.07, fixture: 0x5a564c,
      exposure: 1.52,
      sign: { paper0: "#f8f6f0", paper1: "#e8e4d8", ink: "#1c1a16", rule: "#a09070", kicker: "#6a5a40", sub: "#4a463c" }
    }
  };

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const world = document.getElementById("world");
  const stage = document.getElementById("stage");
  const track = document.getElementById("scroll-track");
  const flat = document.getElementById("flat-gallery");
  const hint = document.getElementById("scroll-hint");
  const lightbox = document.getElementById("lightbox");

  let cfg = layoutConfig();
  let sectionT = {};
  let pathLen = 1;
  let cameraT = 0;
  let targetT = 0;
  let lastTs = 0;
  let glide = null;
  let keyFwd = false;
  let keyBack = false;
  let drag = null;
  let suppressClick = false;
  let lastTab = "";
  let hintHidden = false;
  let exitShown = false;
  let progressFill = null;
  let texLoader = null;
  let _camPos = null;
  let _lookAt = null;
  let _lookDesired = null;
  let _path = { x: 0, z: 0, yaw: 0, theta: 0 };
  let _ahead = { x: 0, z: 0, yaw: 0, theta: 0 };
  let walkBound = false;

  let renderer = null;
  let scene = null;
  let camera = null;
  let clickables = [];
  let workPlaced = []; // {t, x, y, z, artMat, image, texState, id, group}
  let hoverHl = null;
  let hoverId = null;
  let lightIndex = -1;
  let lightSwipe = null;
  let exitDock = null;
  let raf = 0;
  let pageHidden = false;
  let canvasOffscreen = false;
  let qualityDropped = false;
  let slowFrames = 0;
  let lastProgressT = -1;
  let pauseBound = false;
  let resizeTimer = 0;
  let sharedFrame = null;
  let roomSpans = [];
  let hemiLight = null;
  let ambLight = null;
  let _atmA = null;
  let _atmB = null;

  const KEY_SPEED = 2.7;
  const PX_TO_M = 0.028;
  const POS_RATE = 8.5;
  const KEY_FWD = new Set(["ArrowDown", "ArrowRight", "w", "W", "d", "D"]);
  const KEY_BACK = new Set(["ArrowUp", "ArrowLeft", "s", "S", "a", "A"]);

  function layoutConfig() {
    const mobile = window.innerWidth < 720;
    // Larger portraits; hang stays near the 57-inch museum line, high enough
    // that the placard still clears the floor.
    const frameW = mobile ? 1.22 : 1.42;
    const frameH = mobile ? 1.62 : 1.82;
    return {
      mobile,
      totalAngle: mobile ? 1.7 : 2.35,
      hallW: mobile ? 2.85 : 4.35,
      wallH: mobile ? 3.6 : 4.05,
      eye: mobile ? 1.58 : 1.62,
      hang: 1.52,
      frameW,
      frameH,
      bay: (mobile ? 2.0 : 1.9) * frameW,
      titleBay: mobile ? 5.6 : 6.2,
      startPad: mobile ? 7 : 8.5,
      sectionPad: mobile ? 2.0 : 2.3,
      endPad: mobile ? 7 : 8,
      lookBias: mobile ? 0.95 : 1.25,
      camInset: mobile ? 0.12 : 0.2,
      frameToe: mobile ? 0.48 : 0.54
    };
  }

  function clamp01(t) {
    return t < 0 ? 0 : t > 1 ? 1 : t;
  }

  function pixelCap() {
    const dpr = window.devicePixelRatio || 1;
    if (qualityDropped) return Math.min(1, dpr);
    return Math.min(1.35, dpr);
  }

  function useAntialias() {
    return (window.devicePixelRatio || 1) <= 1.01;
  }

  function pageIsPaused() {
    return pageHidden || canvasOffscreen;
  }

  function shouldKeepRendering() {
    if (pageIsPaused()) return false;
    if (keyFwd || keyBack || drag || glide) return true;
    if (Math.abs(targetT - cameraT) > 0.00012) return true;
    return false;
  }

  function kickRender() {
    if (pageIsPaused() || !renderer) return;
    if (raf) return;
    lastTs = 0;
    raf = requestAnimationFrame(tick);
  }

  function stopRender() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function capTexture(tex, maxSize) {
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(4, renderer ? renderer.capabilities.getMaxAnisotropy() : 4);
    const img = tex.image;
    if (img && img.width && img.height) {
      const maxDim = Math.max(img.width, img.height);
      if (maxDim > maxSize) {
        const scale = maxSize / maxDim;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        tex.image = c;
        tex.needsUpdate = true;
      }
    }
    return tex;
  }

  function pathAt(t, out) {
    const theta = t * cfg.totalAngle;
    const p = out || {};
    p.x = cfg.radius * (1 - Math.cos(theta));
    p.z = -cfg.radius * Math.sin(theta);
    p.yaw = -theta;
    p.theta = theta;
    return p;
  }

  // Look-ahead past the end of the arc goes straight along the final heading
  // so the camera does not yaw into the side wall when aheadT would clamp to 1.
  function pathAhead(t, meters, out) {
    t = clamp01(t);
    const remain = (1 - t) * pathLen;
    if (meters <= remain) return pathAt(t + meters / pathLen, out);
    const p = pathAt(1, out);
    const f = fwdDir(p.yaw);
    const extra = meters - remain;
    p.x += f.x * extra;
    p.z += f.z * extra;
    return p;
  }

  function leftDir(yaw) {
    // Outward (left / outer wall) from heading. yaw = -theta.
    return { x: -Math.cos(yaw), z: Math.sin(yaw) };
  }
  function rightDir(yaw) {
    return { x: Math.cos(yaw), z: -Math.sin(yaw) };
  }
  function fwdDir(yaw) {
    return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  }

  function conceptSVG(i) {
    const hues = [32, 28, 38, 24, 42, 20, 34, 30, 26, 36, 22, 40, 18, 33, 29];
    const h = hues[(i - 2 + hues.length) % hues.length];
    const n = String(i).padStart(2, "0");
    return `<svg class="art-svg" viewBox="0 0 200 260" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="200" height="260" fill="none"/>
      <circle cx="100" cy="120" r="${70 + (i % 5) * 4}" fill="none" stroke="hsla(${h},40%,70%,0.45)" stroke-width="0.7"/>
      <circle cx="100" cy="120" r="${40 + (i % 7) * 3}" fill="none" stroke="hsla(${h},45%,75%,0.35)" stroke-width="0.6"/>
      <path d="M40 ${80 + (i % 6) * 6} C70 40, 130 40, 160 ${80 + (i % 4) * 8} S130 ${200 - i}, 40 ${190 - (i % 5) * 6}" fill="none" stroke="hsla(${h},50%,78%,0.55)" stroke-width="1"/>
      <line x1="100" y1="40" x2="100" y2="220" stroke="hsla(${h},30%,80%,0.2)" stroke-width="0.5"/>
      <text x="100" y="248" text-anchor="middle" font-size="11" fill="hsla(${h},30%,80%,0.4)" font-family="serif" letter-spacing="3">${n}</text>
    </svg>`;
  }

  function visualHTML(work, lazy) {
    if (work.image) {
      const src = ASSET + work.image;
      const loading = lazy ? "lazy" : "eager";
      return `<img src="${src}" alt="${escapeHtml(work.alt || work.title)}" loading="${loading}" width="800" height="1000">`;
    }
    if (work.empty === "concept") {
      const n = parseInt((work.no || "0").replace(/\D/g, ""), 10) || 2;
      return `<div class="canvas canvas-concept">${conceptSVG(n)}<div class="mark">Concept<span class="sub">Image coming soon</span></div></div>`;
    }
    if (work.empty === "plaque") {
      return `<div class="canvas canvas-plaque"><div class="mark">${escapeHtml(work.title)}<span class="sub">${escapeHtml(work.date || "Award")}</span></div></div>`;
    }
    return `<div class="canvas canvas-coming"><div class="mark">${escapeHtml(work.emptyLabel || "Photo coming soon")}</div></div>`;
  }

  function placardHTML(work) {
    const meta = [work.date, work.place].filter(Boolean).join(" · ");
    return `<div class="placard">
      ${work.no ? `<p class="no">${escapeHtml(work.no)}</p>` : ""}
      <h3>${escapeHtml(work.title)}</h3>
      ${meta ? `<p class="meta">${escapeHtml(meta)}</p>` : ""}
      ${work.line ? `<p class="line">${escapeHtml(work.line)}</p>` : ""}
    </div>`;
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function estimatePath() {
    let dist = cfg.startPad;
    SECTIONS.forEach((sec) => {
      if (sec.id === "entrance") return;
      dist += cfg.titleBay;
      if (sec.id === "contact") {
        dist += cfg.endPad;
        return;
      }
      const n = WORKS.filter((w) => w.section === sec.id).length;
      dist += n * cfg.bay;
      dist += cfg.sectionPad;
    });
    pathLen = dist + cfg.endPad * 0.2;
  }

  function fitPathToLength() {
    cfg.totalAngle = cfg.mobile ? 1.7 : 2.35;
    cfg.radius = pathLen / cfg.totalAngle;
  }

  function makeCanvasTexture(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.min(4, renderer ? renderer.capabilities.getMaxAnisotropy() : 4);
    return tex;
  }

  function noiseColorTexture(w, h, r, g, b, amp) {
    return makeCanvasTexture(w, h, (ctx, tw, th) => {
      const img = ctx.createImageData(tw, th);
      for (let i = 0; i < tw * th; i++) {
        const j = i * 4;
        const n = (Math.random() - 0.5) * amp;
        img.data[j] = r + n;
        img.data[j + 1] = g + n * 0.95;
        img.data[j + 2] = b + n * 0.85;
        img.data[j + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  function plasterTexture() {
    return noiseColorTexture(256, 256, 240, 236, 228, 16);
  }

  function woodTexture() {
    return makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = "#e6d0b0";
      ctx.fillRect(0, 0, w, h);
      const plank = 32;
      for (let y = 0, k = 0; y < h; y += plank, k++) {
        const shade = (k % 3 === 0 ? 18 : k % 3 === 1 ? 0 : -14);
        ctx.fillStyle = `rgb(${210 + shade},${176 + shade},${132 + shade})`;
        ctx.fillRect(0, y, w, plank - 2);
        ctx.fillStyle = "#8a6a48";
        ctx.fillRect(0, y + plank - 2, w, 2);
      }
    });
  }

  function concreteTexture() {
    return noiseColorTexture(256, 256, 200, 200, 198, 18);
  }

  function stoneTexture() {
    return makeCanvasTexture(256, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const j = i * 4;
        const x = i % w, y = (i / w) | 0;
        const n = (Math.random() - 0.5) * 16;
        const vein = Math.sin((x + y * 0.3) / 18) * 8;
        img.data[j] = 220 + n + vein;
        img.data[j + 1] = 214 + n + vein * 0.8;
        img.data[j + 2] = 200 + n * 0.8 + vein * 0.5;
        img.data[j + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    });
  }

  function carpetTexture() {
    return noiseColorTexture(256, 256, 186, 166, 156, 22);
  }

  function computeSectionSpans() {
    const spans = [];
    let dist = 0;
    spans.push({ id: "entrance", d0: 0, d1: cfg.startPad });
    dist = cfg.startPad;
    SECTIONS.forEach((sec) => {
      if (sec.id === "entrance") return;
      const d0 = dist;
      dist += cfg.titleBay;
      if (sec.id === "contact") {
        dist += cfg.endPad;
        spans.push({ id: sec.id, d0, d1: pathLen });
        return;
      }
      const n = WORKS.filter((w) => w.section === sec.id).length;
      dist += n * cfg.bay + cfg.sectionPad;
      spans.push({ id: sec.id, d0, d1: dist });
    });
    const last = spans[spans.length - 1];
    last.d1 = pathLen;
    return spans.map((s) => ({
      id: s.id,
      t0: s.d0 / pathLen,
      t1: s.d1 / pathLen,
      theta0: (s.d0 / pathLen) * cfg.totalAngle,
      theta1: (s.d1 / pathLen) * cfg.totalAngle
    }));
  }

  function roomIdAt(t) {
    t = clamp01(t);
    for (let i = 0; i < roomSpans.length; i++) {
      if (t < roomSpans[i].t1 || i === roomSpans.length - 1) return roomSpans[i].id;
    }
    return "entrance";
  }

  function roomOf(t) {
    return ROOMS[roomIdAt(t)] || ROOMS.entrance;
  }

  function signTheme(id) {
    return (ROOMS[id] && ROOMS[id].sign) || ROOMS.entrance.sign;
  }

  function lerpNum(a, b, k) {
    return a + (b - a) * k;
  }

  function mixHexInto(out, a, b, k) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    out.setRGB(
      (ar + (br - ar) * k) / 255,
      (ag + (bg - ag) * k) / 255,
      (ab + (bb - ab) * k) / 255
    );
    return out;
  }

  function atmosphereAt(t) {
    t = clamp01(t);
    const blendT = 2.4 / pathLen;
    for (let i = 0; i < roomSpans.length - 1; i++) {
      const b = roomSpans[i].t1;
      if (t < b - blendT) return { a: ROOMS[roomSpans[i].id], b: null, k: 0 };
      if (t <= b + blendT) {
        let k = (t - (b - blendT)) / (2 * blendT);
        k = k * k * (3 - 2 * k);
        return { a: ROOMS[roomSpans[i].id], b: ROOMS[roomSpans[i + 1].id], k };
      }
    }
    return { a: ROOMS[roomSpans[roomSpans.length - 1].id], b: null, k: 0 };
  }

  function applyRoomAtmosphere(t) {
    if (!scene || !roomSpans.length) return;
    const mix = atmosphereAt(t);
    const A = mix.a;
    const B = mix.b;
    const k = B ? mix.k : 0;
    if (!_atmA) {
      _atmA = new THREE.Color();
      _atmB = new THREE.Color();
    }
    const fogC = mixHexInto(_atmA, A.fog, B ? B.fog : A.fog, k);
    if (scene.fog) {
      scene.fog.color.copy(fogC);
      scene.fog.near = lerpNum(A.fogNear, B ? B.fogNear : A.fogNear, k);
      scene.fog.far = lerpNum(A.fogFar, B ? B.fogFar : A.fogFar, k);
    }
    if (scene.background && scene.background.isColor) {
      scene.background.copy(mixHexInto(_atmB, A.bg, B ? B.bg : A.bg, k));
    }
    if (hemiLight) {
      mixHexInto(hemiLight.color, A.hemiSky, B ? B.hemiSky : A.hemiSky, k);
      mixHexInto(hemiLight.groundColor, A.hemiGround, B ? B.hemiGround : A.hemiGround, k);
      hemiLight.intensity = lerpNum(A.hemi, B ? B.hemi : A.hemi, k);
    }
    if (ambLight) {
      mixHexInto(ambLight.color, A.amb, B ? B.amb : A.amb, k);
      ambLight.intensity = lerpNum(A.ambI, B ? B.ambI : A.ambI, k);
    }
    if (renderer) {
      renderer.toneMappingExposure = lerpNum(A.exposure, B ? B.exposure : A.exposure, k);
    }
  }

  function wrapTex(tex, rx, ry) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    return tex;
  }

  // Ribbon of a vertical cylinder about the hall's circle center (radius, 0, 0).
  function cylinderBand(Rwall, th0, th1, y0, y1, inward, segs) {
    const pos = [];
    const nrm = [];
    const uv = [];
    const idx = [];
    const arc = Math.abs(Rwall * (th1 - th0));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const th = th0 + (th1 - th0) * t;
      const x = cfg.radius - Rwall * Math.cos(th);
      const z = -Rwall * Math.sin(th);
      pos.push(x, y0, z, x, y1, z);
      const nx = inward === "left" ? Math.cos(th) : -Math.cos(th);
      const nz = inward === "left" ? Math.sin(th) : -Math.sin(th);
      nrm.push(nx, 0, nz, nx, 0, nz);
      uv.push((arc * t) / 4, 0, (arc * t) / 4, 1);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      if (inward === "left") {
        idx.push(a, b, c, b, d, c);
      } else {
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }

  function floorGeo(Rinner, Router, th0, th1, segs, y, normalUp) {
    const pos = [], nrm = [], uv = [], idx = [];
    const radial = 5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const th = th0 + (th1 - th0) * t;
      for (let j = 0; j <= radial; j++) {
        const s = j / radial;
        const Rw = Rinner + (Router - Rinner) * s;
        const x = cfg.radius - Rw * Math.cos(th);
        const z = -Rw * Math.sin(th);
        pos.push(x, y, z);
        nrm.push(0, normalUp ? 1 : -1, 0);
        uv.push((cfg.radius * th) / 2.6, (s * (Router - Rinner)) / 0.2);
      }
    }
    const stride = radial + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (normalUp) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }


  function addBenches() {
    const wood = new THREE.MeshLambertMaterial({ color: 0x5c3a22 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3a2414 });
    const step = 10;
    const n = Math.floor(pathLen / step);
    const seatW = 1.55;
    const seatD = 0.4;
    const seatH = 0.07;
    const h = 0.44;
    const wallDist = cfg.hallW / 2 - 0.48;
    const poses = [];
    for (let i = 1; i < n; i++) {
      const t = (i * step) / pathLen;
      if (t < 0.04 || t > 0.93) continue;
      let nearDoor = false;
      for (let s = 1; s < roomSpans.length; s++) {
        if (Math.abs(t - roomSpans[s].t0) * pathLen < 1.3) { nearDoor = true; break; }
      }
      if (nearDoor) continue;
      const p = pathAt(t);
      const dir = rightDir(p.yaw);
      poses.push({
        x: p.x + dir.x * wallDist,
        z: p.z + dir.z * wallDist,
        yaw: p.yaw + Math.PI / 2
      });
    }
    if (!poses.length) return;
    const dummy = new THREE.Object3D();
    function stamp(mesh, localX, localY, localZ, i, pose) {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(localX, localY, localZ);
      dummy.updateMatrix();
      const local = dummy.matrix.clone();
      dummy.position.set(pose.x, 0, pose.z);
      dummy.rotation.set(0, pose.yaw, 0);
      dummy.updateMatrix();
      dummy.matrix.multiply(local);
      mesh.setMatrixAt(i, dummy.matrix);
    }
    const seats = new THREE.InstancedMesh(new THREE.BoxGeometry(seatW, seatH, seatD), wood, poses.length);
    const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(seatW, 0.28, 0.05), wood, poses.length);
    const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, h, 0.07), dark, poses.length * 4);
    poses.forEach((pose, i) => {
      stamp(seats, 0, h, 0, i, pose);
      stamp(backs, 0, h + 0.16, -seatD / 2 + 0.03, i, pose);
      let k = 0;
      [-0.62, 0.62].forEach((x) => {
        stamp(legs, x, h / 2, seatD * 0.28, i * 4 + k, pose); k++;
        stamp(legs, x, h / 2, -seatD * 0.28, i * 4 + k, pose); k++;
      });
    });
    seats.instanceMatrix.needsUpdate = true;
    backs.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
    seats.frustumCulled = backs.frustumCulled = legs.frustumCulled = false;
    scene.add(seats, backs, legs);
  }

  function floorMap(kind, maps) {
    if (kind === "concrete") return maps.concrete;
    if (kind === "stone") return maps.stone;
    if (kind === "carpet") return maps.carpet;
    return maps.wood;
  }

  function addDoorways() {
    if (roomSpans.length < 2) return;
    const wallH = cfg.wallH;
    const half = cfg.hallW / 2;
    const jambW = 0.11;
    const jambD = 0.22;
    const lintelH = 0.16;
    const mat = new THREE.MeshLambertMaterial({ color: 0x2e261c });
    const jambGeo = new THREE.BoxGeometry(jambW, wallH, jambD);
    const lintelGeo = new THREE.BoxGeometry(cfg.hallW + 0.06, lintelH, jambD);
    const threshGeo = new THREE.BoxGeometry(cfg.hallW + 0.04, 0.03, 0.32);
    const n = roomSpans.length - 1;
    const jambs = new THREE.InstancedMesh(jambGeo, mat, n * 2);
    const lintels = new THREE.InstancedMesh(lintelGeo, mat, n);
    const thresh = new THREE.InstancedMesh(threshGeo, mat, n);
    const dummy = new THREE.Object3D();
    for (let i = 1; i < roomSpans.length; i++) {
      const p = pathAt(roomSpans[i].t0);
      const l = leftDir(p.yaw);
      const r = rightDir(p.yaw);
      const inset = half - jambW * 0.45;
      const k = i - 1;
      dummy.position.set(p.x + l.x * inset, wallH / 2, p.z + l.z * inset);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.updateMatrix();
      jambs.setMatrixAt(k * 2, dummy.matrix);
      dummy.position.set(p.x + r.x * inset, wallH / 2, p.z + r.z * inset);
      dummy.updateMatrix();
      jambs.setMatrixAt(k * 2 + 1, dummy.matrix);
      dummy.position.set(p.x, wallH - lintelH / 2, p.z);
      dummy.updateMatrix();
      lintels.setMatrixAt(k, dummy.matrix);
      dummy.position.set(p.x, 0.015, p.z);
      dummy.updateMatrix();
      thresh.setMatrixAt(k, dummy.matrix);
    }
    jambs.instanceMatrix.needsUpdate = true;
    lintels.instanceMatrix.needsUpdate = true;
    thresh.instanceMatrix.needsUpdate = true;
    jambs.frustumCulled = lintels.frustumCulled = thresh.frustumCulled = false;
    scene.add(jambs, lintels, thresh);
  }

  function buildHallway() {
    const R = cfg.radius;
    const half = cfg.hallW / 2;
    const Rleft = R + half;
    const Rright = Math.max(R - half, 1.2);
    const wallH = cfg.wallH;
    const totalSegs = Math.max(48, Math.round(pathLen * 0.4));
    const inset = 0.012;

    const maps = {
      plaster: wrapTex(plasterTexture(), 1, 1),
      wood: wrapTex(woodTexture(), 1, 1),
      concrete: wrapTex(concreteTexture(), 1, 1),
      stone: wrapTex(stoneTexture(), 1, 1),
      carpet: wrapTex(carpetTexture(), 1, 1)
    };

    roomSpans.forEach((span, si) => {
      const room = ROOMS[span.id] || ROOMS.entrance;
      const th0 = si === 0 ? -0.1 : span.theta0;
      const th1 = si === roomSpans.length - 1 ? cfg.totalAngle + 0.08 : span.theta1;
      const segs = Math.max(6, Math.round(totalSegs * Math.max(0.04, (span.t1 - span.t0))));
      const wallMat = new THREE.MeshLambertMaterial({
        map: maps.plaster,
        color: room.wall,
        side: THREE.DoubleSide
      });
      const baseMat = new THREE.MeshLambertMaterial({ color: room.base, side: THREE.DoubleSide });
      const crownMat = new THREE.MeshLambertMaterial({ color: room.crown, side: THREE.DoubleSide });
      const ceilMat = new THREE.MeshLambertMaterial({ color: room.ceil, side: THREE.DoubleSide });
      const floorMapTex = floorMap(room.floorKind, maps);
      const floorMat = room.floorKind === "carpet"
        ? new THREE.MeshLambertMaterial({ map: floorMapTex, color: room.floor, side: THREE.DoubleSide })
        : new THREE.MeshPhongMaterial({
          map: floorMapTex,
          color: room.floor,
          shininess: room.floorKind === "wood" ? 14 : 8,
          specular: room.floorKind === "wood" ? 0x3a2a18 : 0x2a2a28,
          side: THREE.DoubleSide
        });
      scene.add(new THREE.Mesh(cylinderBand(Rleft, th0, th1, 0, wallH, "left", segs), wallMat));
      scene.add(new THREE.Mesh(cylinderBand(Rright, th0, th1, 0, wallH, "right", segs), wallMat));
      scene.add(new THREE.Mesh(cylinderBand(Rleft - inset, th0, th1, 0, 0.14, "left", segs), baseMat));
      scene.add(new THREE.Mesh(cylinderBand(Rright + inset, th0, th1, 0, 0.14, "right", segs), baseMat));
      scene.add(new THREE.Mesh(cylinderBand(Rleft - inset, th0, th1, wallH - 0.1, wallH, "left", segs), crownMat));
      scene.add(new THREE.Mesh(cylinderBand(Rright + inset, th0, th1, wallH - 0.1, wallH, "right", segs), crownMat));
      scene.add(new THREE.Mesh(floorGeo(Rright, Rleft, th0, th1, segs, 0, true), floorMat));
      scene.add(new THREE.Mesh(floorGeo(Rright, Rleft, th0, th1, segs, wallH, false), ceilMat));
      if (si === roomSpans.length - 1) {
        const end = pathAt(1);
        const endGeo = new THREE.PlaneGeometry(cfg.hallW + 0.08, wallH);
        const endMesh = new THREE.Mesh(endGeo, wallMat.clone());
        const f = fwdDir(end.yaw);
        endMesh.position.set(end.x + f.x * 0.04, wallH / 2, end.z + f.z * 0.04);
        endMesh.rotation.y = end.yaw;
        scene.add(endMesh);
      }
    });

    addDoorways();

    const startRoom = ROOMS.entrance;
    hemiLight = new THREE.HemisphereLight(startRoom.hemiSky, startRoom.hemiGround, startRoom.hemi);
    ambLight = new THREE.AmbientLight(startRoom.amb, startRoom.ambI);
    scene.add(hemiLight);
    scene.add(ambLight);

    const nLights = Math.max(7, Math.round(pathLen / 5.6));
    const fixtureMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.025, 0.05), fixtureMat, nLights + 1);
    const armMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.12, 0.035), fixtureMat, nLights + 1);
    const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), bulbMat, nLights + 1);
    const coneMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1.05, 2.5, 12, 1, true), beamMat, nLights + 1);
    const trackMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.03, 1), fixtureMat, nLights);
    railMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((nLights + 1) * 3), 3);
    armMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((nLights + 1) * 3), 3);
    bulbMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((nLights + 1) * 3), 3);
    coneMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((nLights + 1) * 3), 3);
    trackMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nLights * 3), 3);
    const dummy = new THREE.Object3D();
    const lightStep = Math.max(4, Math.round(nLights / 8));
    const fillStep = Math.max(8, Math.round(nLights / 5));
    const tmpC = new THREE.Color();
    let prev = null;
    for (let i = 0; i <= nLights; i++) {
      const t = i / nLights;
      const p = pathAt(t);
      const room = roomOf(t);
      if (i % lightStep === 0) {
        const spot = new THREE.SpotLight(room.light, room.spot, 16, Math.PI / 6.5, 0.5, 1.0);
        spot.position.set(p.x, wallH - 0.06, p.z);
        spot.target.position.set(p.x, 0.05, p.z);
        scene.add(spot);
        scene.add(spot.target);
      }
      if (i % fillStep === 0) {
        const wash = new THREE.PointLight(room.light, room.wash, 12, 1.4);
        wash.position.set(p.x, wallH - 0.35, p.z);
        scene.add(wash);
      }

      dummy.position.set(p.x, wallH - 0.03, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railMesh.setMatrixAt(i, dummy.matrix);
      tmpC.setHex(room.fixture);
      railMesh.setColorAt(i, tmpC);
      armMesh.setColorAt(i, tmpC);

      dummy.position.set(p.x, wallH - 0.09, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      armMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, wallH - 0.16, p.z);
      dummy.updateMatrix();
      bulbMesh.setMatrixAt(i, dummy.matrix);
      tmpC.setHex(room.bulb);
      bulbMesh.setColorAt(i, tmpC);

      dummy.position.set(p.x, wallH - 0.16 - 1.25, p.z);
      dummy.updateMatrix();
      coneMesh.setMatrixAt(i, dummy.matrix);
      tmpC.setHex(room.beam);
      coneMesh.setColorAt(i, tmpC);

      if (prev) {
        const midT = (i - 0.5) / nLights;
        const mid = pathAt(midT);
        const dx = p.x - prev.x, dz = p.z - prev.z;
        const len = Math.sqrt(dx * dx + dz * dz) + 0.04;
        dummy.position.set(mid.x, wallH - 0.015, mid.z);
        dummy.rotation.set(0, mid.yaw, 0);
        dummy.scale.set(1, 1, len);
        dummy.updateMatrix();
        trackMesh.setMatrixAt(i - 1, dummy.matrix);
        tmpC.setHex(roomOf(midT).fixture);
        trackMesh.setColorAt(i - 1, tmpC);
      }
      prev = { x: p.x, z: p.z };
    }
    railMesh.instanceMatrix.needsUpdate = true;
    armMesh.instanceMatrix.needsUpdate = true;
    bulbMesh.instanceMatrix.needsUpdate = true;
    coneMesh.instanceMatrix.needsUpdate = true;
    trackMesh.instanceMatrix.needsUpdate = true;
    railMesh.instanceColor.needsUpdate = true;
    armMesh.instanceColor.needsUpdate = true;
    bulbMesh.instanceColor.needsUpdate = true;
    coneMesh.instanceColor.needsUpdate = true;
    trackMesh.instanceColor.needsUpdate = true;
    railMesh.frustumCulled = armMesh.frustumCulled = bulbMesh.frustumCulled = false;
    coneMesh.frustumCulled = trackMesh.frustumCulled = false;
    scene.add(railMesh, armMesh, bulbMesh, coneMesh, trackMesh);
    const endRoom = roomOf(0.97);
    const endLight = new THREE.PointLight(endRoom.light, 8, 12, 1.2);
    const endP = pathAt(0.97);
    endLight.position.set(endP.x, wallH * 0.7, endP.z);
    scene.add(endLight);

    addBenches();
  }

  function artCanvas(work) {
    const W = 512, H = 682;
    return makeCanvasTexture(W, H, (ctx) => {
      if (work.empty === "concept") {
        const n = parseInt((work.no || "0").replace(/\D/g, ""), 10) || 2;
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, "#1f1a16");
        g.addColorStop(0.5, "#2c241c");
        g.addColorStop(1, "#3a2e22");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "rgba(212,184,130,0.4)";
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 147 + (n % 5) * 5, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 87 + (n % 7) * 4, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "rgba(232,214,180,0.78)";
        ctx.font = "600 28px 'Cormorant Garamond', serif";
        ctx.textAlign = "center";
        ctx.letterSpacing = "5px";
        ctx.fillText("CONCEPT", W / 2, H * 0.5);
        ctx.font = "600 12px 'Source Sans 3', sans-serif";
        ctx.fillStyle = "rgba(232,214,180,0.55)";
        ctx.fillText("IMAGE COMING SOON", W / 2, H * 0.5 + 24);
        ctx.font = "500 15px 'Cormorant Garamond', serif";
        ctx.fillText(String(n).padStart(2, "0"), W / 2, H * 0.86);
      } else if (work.empty === "plaque") {
        const g = ctx.createRadialGradient(W / 2, H * 0.4, 27, W / 2, H * 0.5, 347);
        g.addColorStop(0, "#c4a265");
        g.addColorStop(1, "#7a5a2e");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#2a1d0e";
        ctx.textAlign = "center";
        ctx.font = "600 31px 'Cormorant Garamond', serif";
        wrapText(ctx, work.title, W / 2, H * 0.46, W * 0.78, 37);
        ctx.font = "600 13px 'Source Sans 3', sans-serif";
        ctx.fillText((work.date || "Award").toUpperCase(), W / 2, H * 0.62);
      } else {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, "#efe6d6");
        g.addColorStop(1, "#c9b79a");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "rgba(80,58,32,0.55)";
        ctx.textAlign = "center";
        ctx.font = "600 24px 'Cormorant Garamond', serif";
        wrapText(ctx, work.emptyLabel || "Photo coming soon", W / 2, H * 0.5, W * 0.7, 29);
      }
    });
  }

  function wrapText(ctx, text, x, y, maxW, lineH) {
    const words = String(text).split(" ");
    const lines = [];
    let line = "";
    words.forEach((w) => {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = w;
      } else line = test;
    });
    if (line) lines.push(line);
    const start = y - ((lines.length - 1) * lineH) / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, x, start + i * lineH));
  }

  function placardTexture(work) {
    const W = 512, H = 210;
    return makeCanvasTexture(W, H, (ctx) => {
      ctx.fillStyle = "#f3eadc";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#d7c7a8";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);
      let y = 28;
      ctx.textAlign = "left";
      if (work.no) {
        ctx.fillStyle = "#8d6d3e";
        ctx.font = "700 14px 'Source Sans 3', sans-serif";
        ctx.fillText(String(work.no).toUpperCase(), 20, y);
        y += 26;
      }
      ctx.fillStyle = "#1c1712";
      ctx.font = "600 22px 'Cormorant Garamond', serif";
      wrapTextLeft(ctx, work.title, 20, y, W - 40, 25);
      y += 25 * Math.max(1, Math.ceil(ctx.measureText(work.title).width / (W - 40))) + 9;
      const meta = [work.date, work.place].filter(Boolean).join("  ·  ");
      if (meta) {
        ctx.fillStyle = "#4a4036";
        ctx.font = "400 13px 'Source Sans 3', sans-serif";
        ctx.fillText(meta, 20, y);
        y += 21;
      }
      if (work.line) {
        ctx.fillStyle = "#2e271f";
        ctx.font = "400 14px 'Source Sans 3', sans-serif";
        wrapTextLeft(ctx, work.line, 20, y, W - 40, 18);
      }
    });
  }

  function wrapTextLeft(ctx, text, x, y, maxW, lineH) {
    const words = String(text).split(" ");
    let line = "";
    words.forEach((w) => {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y);
        y += lineH;
        line = w;
      } else line = test;
    });
    if (line) ctx.fillText(line, x, y);
  }

  function titleTexture(kicker, title, sub, roomId) {
    const pal = signTheme(roomId);
    const W = 512, H = 210;
    return makeCanvasTexture(W, H, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.paper0);
      g.addColorStop(1, pal.paper1);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = pal.rule;
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
      ctx.strokeStyle = pal.kicker;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(9, 9, W - 18, H - 18);
      ctx.textAlign = "center";
      if (kicker) {
        ctx.fillStyle = pal.kicker;
        ctx.font = "700 12px 'Source Sans 3', sans-serif";
        ctx.fillText(String(kicker).toUpperCase(), W / 2, 45);
      }
      ctx.fillStyle = pal.ink;
      ctx.font = "600 27px 'Cormorant Garamond', serif";
      wrapText(ctx, title, W / 2, sub ? 95 : 110, W - 60, 31);
      if (sub) {
        ctx.fillStyle = pal.sub;
        ctx.font = "italic 500 14px 'Cormorant Garamond', serif";
        wrapText(ctx, sub, W / 2, 165, W - 70, 18);
      }
    });
  }

  function placeOnWall(t, side, y, mesh, toe) {
    const p = pathAt(t);
    const dir = side === "left" ? leftDir(p.yaw) : rightDir(p.yaw);
    const phi = toe || 0;
    const pull = phi ? (cfg.frameW * 0.5) * Math.sin(Math.abs(phi)) + 0.08 : 0;
    const wallDist = cfg.hallW / 2 - 0.03 - pull;
    mesh.position.set(p.x + dir.x * wallDist, y, p.z + dir.z * wallDist);
    if (side === "left") mesh.rotation.y = p.yaw + Math.PI / 2 - phi;
    else mesh.rotation.y = p.yaw - Math.PI / 2 + phi;
    scene.add(mesh);
    return mesh;
  }

  function placeWork(work, t, side) {
    const group = new THREE.Group();
    const fw = cfg.frameW;
    const fh = cfg.frameH;
    if (!sharedFrame) {
      sharedFrame = {
        mouldGeo: new THREE.BoxGeometry(fw + 0.08, fh + 0.08, 0.04),
        innerGeo: new THREE.BoxGeometry(fw, fh, 0.01),
        artGeo: new THREE.PlaneGeometry(fw - 0.02, fh - 0.02),
        gold: new THREE.MeshPhongMaterial({
          color: 0xc4a574,
          shininess: 48,
          specular: 0x8a7040,
          emissive: 0x2a1c08,
          emissiveIntensity: 0.22
        }),
        inner: new THREE.MeshLambertMaterial({ color: 0x1a1612 })
      };
    }
    const mould = new THREE.Mesh(sharedFrame.mouldGeo, sharedFrame.gold);
    mould.position.z = 0.01;
    group.add(mould);
    const inner = new THREE.Mesh(sharedFrame.innerGeo, sharedFrame.inner);
    inner.position.z = 0.028;
    group.add(inner);

    const artMat = new THREE.MeshLambertMaterial();
    if (!work.image) {
      artMat.map = artCanvas(work);
    }
    const art = new THREE.Mesh(sharedFrame.artGeo, artMat);
    art.position.z = 0.036;
    group.add(art);

    const pTex = placardTexture(work);
    const pH = Math.min(0.46, fw * (380 / 1024));
    const placard = new THREE.Mesh(
      new THREE.PlaneGeometry(fw, pH),
      new THREE.MeshLambertMaterial({ map: pTex, emissive: 0x3a3020, emissiveIntensity: 0.12 })
    );
    placard.position.set(0, -fh / 2 - 0.05 - pH / 2, 0.02);
    group.add(placard);

    art.userData.id = work.id;
    mould.userData.id = work.id;
    inner.userData.id = work.id;
    placard.userData.id = work.id;
    clickables.push(art, mould, inner, placard);

    placeOnWall(t, side, cfg.hang, group, cfg.frameToe || 0);
    workPlaced.push({
      t,
      x: group.position.x,
      y: group.position.y,
      z: group.position.z,
      artMat,
      image: work.image || null,
      texState: 0,
      id: work.id,
      group
    });
  }

  function placeTitle(sec, t) {
    const tex = titleTexture(sec.kicker, sec.wall, null, sec.id);
    const w = 1.7, h = 0.7;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshLambertMaterial({ map: tex, emissive: 0x3a3020, emissiveIntensity: 0.15 })
    );
    placeOnWall(t, "left", cfg.hang + 0.1, mesh);
  }

  function placeSign(t) {
    const tex = titleTexture("Warren Daisey", "A Gallery of Accomplishments", "Scroll or swipe to walk through the hall", "entrance");
    const w = 1.9, h = 0.85;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshLambertMaterial({ map: tex, emissive: 0x3a3020, emissiveIntensity: 0.15 })
    );
    placeOnWall(t, "left", cfg.hang + 0.05, mesh);
  }

  function placeExit(t) {
    const tex = titleTexture("The exit", "Let’s Connect", "Recruiting for biomedical or technical sales, or want to talk about Fold-Out-Fit?", "contact");
    const w = 2.1, h = 0.95;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshLambertMaterial({ map: tex, emissive: 0x3a3020, emissiveIntensity: 0.15 })
    );
    const p = pathAt(t);
    const f = fwdDir(p.yaw);
    mesh.material.side = THREE.DoubleSide;
    const end = pathAt(1);
    const fe = fwdDir(end.yaw);
    mesh.position.set(end.x - fe.x * 0.1, cfg.hang + 0.15, end.z - fe.z * 0.1);
    mesh.rotation.y = end.yaw;
    scene.add(mesh);
    sectionT.contact = Math.max(0, 1 - 4.2 / pathLen);
  }

  function placeWorks() {
    clickables = [];
    workPlaced = [];
    sectionT = { entrance: 0 };
    function tOf(d) { return Math.min(0.985, Math.max(0, d / pathLen)); }

    placeSign(tOf(cfg.startPad * (cfg.mobile ? 0.88 : 0.4)));

    let dist = cfg.startPad;
    SECTIONS.forEach((sec) => {
      if (sec.id === "entrance") return;
      const works = WORKS.filter((w) => w.section === sec.id);
      sectionT[sec.id] = tOf(dist + 0.4);
      if (sec.wall) placeTitle(sec, tOf(dist + cfg.titleBay * 0.5));
      dist += cfg.titleBay;

      if (sec.id === "contact") {
        placeExit(tOf(dist + 1.4));
        dist += cfg.endPad;
        return;
      }

      works.forEach((work) => {
        placeWork(work, tOf(dist), "left");
        dist += cfg.bay;
      });
      dist += cfg.sectionPad;
    });
  }

  function ensureExitDock() {
    if (exitDock) return;
    exitDock = document.createElement("div");
    exitDock.id = "exit-dock";
    exitDock.hidden = true;
    exitDock.innerHTML = `<a href="/contact/">Let’s connect</a><a class="ghost" href="/">Back to the main site</a>`;
    document.body.appendChild(exitDock);
  }

  function disposeScene() {
    stopRender();
    sharedFrame = null;
    hoverHl = null;
    hoverId = null;
    if (renderer) {
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    }
    if (scene) {
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
    }
    renderer = null;
    scene = null;
    camera = null;
    hemiLight = null;
    ambLight = null;
    clickables = [];
  }

  function build3D() {
    if (typeof THREE === "undefined") {
      console.error("three.js failed to load");
      return;
    }
    disposeScene();
    cfg = layoutConfig();
    estimatePath();
    fitPathToLength();
    roomSpans = computeSectionSpans();

    if (world) world.style.display = "none";
    scene = new THREE.Scene();
    scene.background = new THREE.Color(ROOMS.entrance.bg);
    scene.fog = new THREE.Fog(ROOMS.entrance.fog, ROOMS.entrance.fogNear, ROOMS.entrance.fogFar);

    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight;
    camera = new THREE.PerspectiveCamera(cfg.mobile ? 54 : 50, w / h, 0.08, pathLen + 20);

    if (!_camPos) {
      _camPos = new THREE.Vector3();
      _lookAt = new THREE.Vector3();
      _lookDesired = new THREE.Vector3();
    }
    texLoader = new THREE.TextureLoader();

    qualityDropped = false;
    slowFrames = 0;
    sharedFrame = null;
    renderer = new THREE.WebGLRenderer({
      antialias: useAntialias(),
      alpha: false,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(pixelCap());
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.45;
    renderer.domElement.id = "gallery-gl";
    renderer.domElement.setAttribute("aria-hidden", "true");
    stage.appendChild(renderer.domElement);

    buildHallway();
    placeWorks();
    ensureExitDock();
    bindCanvasClicks();

    track.style.height = "0px";
    track.style.display = "none";
    document.documentElement.classList.add("is-walking");
    if (!progressFill) {
      progressFill = document.querySelector("#walk-progress > span");
    }
    loadNearbyTextures();
    applyCamera(true, 0);
    if (renderer && scene && camera) renderer.render(scene, camera);
    kickRender();
    bindPauseObservers();
    stage.dataset.ready = "1";
  }

  function bindCanvasClicks() {
    const el = renderer.domElement;
    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    function setMouse(e) {
      const r = el.getBoundingClientRect();
      const w = r.width || 1, h = r.height || 1;
      mouse.x = ((e.clientX - r.left) / w) * 2 - 1;
      mouse.y = -((e.clientY - r.top) / h) * 2 + 1;
    }
    function hitWork(e) {
      if (!camera || !clickables.length) return null;
      setMouse(e);
      ray.setFromCamera(mouse, camera);
      const hits = ray.intersectObjects(clickables, false);
      if (hits[0] && hits[0].object.userData.id) return hits[0].object.userData.id;
      return null;
    }
    window.__galleryHit = hitWork;

    function ensureHoverHl() {
      if (hoverHl || !scene) return;
      const fw = cfg.frameW, fh = cfg.frameH;
      hoverHl = new THREE.Mesh(
        new THREE.BoxGeometry(fw + 0.11, fh + 0.11, 0.012),
        new THREE.MeshBasicMaterial({
          color: 0xf3ddb0,
          transparent: true,
          opacity: 0.38,
          depthWrite: false
        })
      );
      hoverHl.visible = false;
      hoverHl.raycast = function () {};
      scene.add(hoverHl);
    }

    function setHover(id) {
      if (id === hoverId) return;
      hoverId = id || null;
      ensureHoverHl();
      if (!hoverHl) return;
      const placed = id ? workPlaced.find((w) => w.id === id) : null;
      if (placed && placed.group) {
        const g = placed.group;
        g.updateMatrixWorld();
        hoverHl.position.copy(g.position);
        hoverHl.quaternion.copy(g.quaternion);
        const off = new THREE.Vector3(0, 0, 0.055).applyQuaternion(g.quaternion);
        hoverHl.position.add(off);
        hoverHl.visible = true;
      } else {
        hoverHl.visible = false;
      }
      if (renderer && scene && camera && !raf) renderer.render(scene, camera);
    }

    let cursorAt = 0;
    el.addEventListener("mousemove", (e) => {
      if (lightOpen()) return;
      const now = performance.now();
      if (now - cursorAt < 50) return;
      cursorAt = now;
      const id = hitWork(e);
      el.style.cursor = id ? "pointer" : "default";
      setHover(id);
    });
    el.addEventListener("mouseleave", () => {
      el.style.cursor = "default";
      setHover(null);
    });
    el.addEventListener("click", (e) => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const id = hitWork(e);
      if (id) openLight(id);
    });
  }

  function isWalkUi(target) {
    if (!target || !target.closest) return false;
    return !!(
      target.closest(".tabs") ||
      target.closest(".topbar") ||
      target.closest("#lightbox") ||
      target.closest("dialog") ||
      target.closest("#exit-dock") ||
      target.closest(".skip")
    );
  }

  function lightOpen() {
    return !!(lightbox && (lightbox.open || lightbox.hasAttribute("open")));
  }

  function cancelGlide() {
    glide = null;
  }

  function loadNearbyTextures() {
    if (!texLoader || !workPlaced.length) return;
    const ahead = 18;
    const behind = 8;
    const dropAhead = 32;
    const dropBehind = 16;
    for (let i = 0; i < workPlaced.length; i++) {
      const w = workPlaced[i];
      if (!w.image || !w.artMat) continue;
      const ds = (w.t - cameraT) * pathLen;
      if (w.texState === 2 && (ds < -dropBehind || ds > dropAhead)) {
        if (w.artMat.map) {
          w.artMat.map.dispose();
          w.artMat.map = null;
          w.artMat.needsUpdate = true;
        }
        w.texState = 0;
        continue;
      }
      if (w.texState || ds < -behind || ds > ahead) continue;
      w.texState = 1;
      texLoader.load(ASSET + w.image, (tex) => {
        if (!renderer || !w.artMat || w.texState === 0) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        capTexture(tex, 1024);
        w.artMat.map = tex;
        w.artMat.needsUpdate = true;
        w.texState = 2;
        kickRender();
      });
    }
  }

  function nudgeTarget(meters) {
    targetT = clamp01(targetT + meters / pathLen);
  }

  function onWheel(e) {
    if (reduced || lightOpen() || isWalkUi(e.target)) return;
    e.preventDefault();
    cancelGlide();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= window.innerHeight;
    nudgeTarget(dy * PX_TO_M);
    kickRender();
  }

  function onPointerDown(e) {
    if (reduced || lightOpen() || isWalkUi(e.target)) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: targetT, moved: false };
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && dx * dx + dy * dy < 144) return;
    drag.moved = true;
    suppressClick = true;
    cancelGlide();
    if (e.cancelable) e.preventDefault();
    targetT = clamp01(drag.t - dy * PX_TO_M / pathLen);
    kickRender();
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    if (moved) {
      suppressClick = true;
      return;
    }
    if (lightOpen() || reduced) return;
    const hit = window.__galleryHit ? window.__galleryHit(e) : null;
    if (hit) {
      suppressClick = true;
      openLight(hit);
    }
  }

  function onTouchMove(e) {
    if (reduced || lightOpen() || !drag) return;
    if (isWalkUi(e.target)) return;
    if (e.cancelable) e.preventDefault();
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      closeLight();
      return;
    }
    if (lightOpen()) {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        lightNext();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        lightPrev();
      }
      return;
    }
    if (reduced) return;
    if (KEY_FWD.has(e.key)) {
      e.preventDefault();
      cancelGlide();
      keyFwd = true;
      kickRender();
    } else if (KEY_BACK.has(e.key)) {
      e.preventDefault();
      cancelGlide();
      keyBack = true;
      kickRender();
    }
  }

  function onKeyUp(e) {
    if (KEY_FWD.has(e.key)) keyFwd = false;
    if (KEY_BACK.has(e.key)) keyBack = false;
  }

  function onResize() {
    if (!renderer || !camera) return;
    const mobile = window.innerWidth < 720;
    if (mobile !== cfg.mobile) {
      const t = targetT;
      build3D();
      targetT = cameraT = clamp01(t);
      applyCamera(true, 0);
      if (renderer && scene && camera) renderer.render(scene, camera);
    } else {
      const w = stage.clientWidth || window.innerWidth;
      const h = stage.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelCap());
      renderer.setSize(w, h);
    }
    kickRender();
  }

  function bindPauseObservers() {
    if (pauseBound) return;
    pauseBound = true;
    pageHidden = document.hidden;
    document.addEventListener("visibilitychange", () => {
      pageHidden = document.hidden;
      if (pageHidden) stopRender();
      else kickRender();
    });
    if (typeof IntersectionObserver === "function" && stage) {
      const io = new IntersectionObserver((entries) => {
        const hit = entries[0];
        canvasOffscreen = !!(hit && hit.intersectionRatio === 0);
        if (canvasOffscreen) stopRender();
        else kickRender();
      }, { threshold: 0 });
      io.observe(stage);
    }
  }

  function bindWalkInput() {
    if (walkBound) return;
    walkBound = true;
    window.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    stage.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", () => { keyFwd = false; keyBack = false; drag = null; });
  }

  function applyCamera(immediate, dt) {
    if (!camera) return;
    const dts = dt == null ? 1 / 60 : dt;

    if (keyFwd || keyBack) {
      cancelGlide();
      const dir = (keyFwd ? 1 : 0) + (keyBack ? -1 : 0);
      targetT = clamp01(targetT + dir * (KEY_SPEED / pathLen) * dts);
    }

    if (glide) {
      const k = Math.min(1, (performance.now() - glide.t0) / glide.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      targetT = glide.from + (glide.to - glide.from) * e;
      if (k >= 1) {
        targetT = glide.to;
        glide = null;
      }
    }

    targetT = clamp01(targetT);
    if (immediate || glide) {
      cameraT = targetT;
    } else {
      const a = 1 - Math.exp(-POS_RATE * dts);
      cameraT += (targetT - cameraT) * a;
      if (Math.abs(targetT - cameraT) < 0.00015) cameraT = targetT;
    }

    const p = pathAt(cameraT, _path);
    const yaw = p.yaw;
    const lxdir = -Math.cos(yaw);
    const lzdir = Math.sin(yaw);
    const inset = cfg.camInset || 0.08;
    _camPos.set(p.x + lxdir * inset, cfg.eye, p.z + lzdir * inset);
    camera.position.copy(_camPos);

    let sumW = 0, wx = 0, wy = 0, wz = 0;
    const peak = 2.9;
    const sigma = 1.85;
    const twoSig = 2 * sigma * sigma;
    for (let i = 0; i < workPlaced.length; i++) {
      const w = workPlaced[i];
      const ds = (w.t - cameraT) * pathLen;
      if (ds < 0.4 || ds > 6.8) continue;
      const d = ds - peak;
      const wt = Math.exp(-(d * d) / twoSig);
      if (wt < 0.02) continue;
      wx += w.x * wt;
      wy += w.y * wt;
      wz += w.z * wt;
      sumW += wt;
    }
    const hasArt = sumW > 1e-4;
    const aheadDist = hasArt ? 3.1 : 4.2;
    const ahead = pathAhead(cameraT, aheadDist, _ahead);
    const axdir = -Math.cos(ahead.yaw);
    const azdir = Math.sin(ahead.yaw);
    const bias = hasArt ? (cfg.lookBias || 1.25) : 0.5;
    let lx = ahead.x + axdir * bias;
    let ly = cfg.eye * 0.28 + cfg.hang * 0.72;
    let lz = ahead.z + azdir * bias;
    if (hasArt) {
      const k = Math.min(0.45, 0.22 + 0.24 * Math.min(1, sumW));
      lx += (wx / sumW - lx) * k;
      ly += (wy / sumW - ly) * k * 0.4;
      lz += (wz / sumW - lz) * k;
    }
    _lookDesired.set(lx, ly, lz);
    // Heading is a pure function of cameraT: no look lerp, so a fast flick
    // cannot overshoot or add yaw beyond the position-based view.
    _lookAt.copy(_lookDesired);
    camera.lookAt(_lookAt);
    applyRoomAtmosphere(cameraT);

    loadNearbyTextures();

    if (hint && !hintHidden && cameraT > 0.03) {
      hint.classList.add("is-hidden");
      hintHidden = true;
    } else if (hint && hintHidden && cameraT <= 0.02) {
      hint.classList.remove("is-hidden");
      hintHidden = false;
    }
    updateActiveTab(cameraT);
    const showExit = cameraT >= (sectionT.contact || 0.92) - 0.01;
    if (exitDock && showExit !== exitShown) {
      exitDock.hidden = !showExit;
      exitShown = showExit;
    }
    if (progressFill && Math.abs(cameraT - lastProgressT) > 0.0002) {
      progressFill.style.transform = "scaleX(" + cameraT + ")";
      lastProgressT = cameraT;
    }
  }

  function tick(now) {
    raf = 0;
    if (!renderer || pageIsPaused()) return;
    const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    if (dt > 0.038) slowFrames++;
    else if (slowFrames > 0) slowFrames--;
    if (!qualityDropped && slowFrames > 24) {
      qualityDropped = true;
      const w = stage.clientWidth || window.innerWidth;
      const h = stage.clientHeight || window.innerHeight;
      renderer.setPixelRatio(pixelCap());
      renderer.setSize(w, h);
    }
    applyCamera(false, dt);
    if (scene && camera) renderer.render(scene, camera);
    if (shouldKeepRendering()) raf = requestAnimationFrame(tick);
  }

  function updateActiveTab(t) {
    const ids = SECTIONS;
    let current = "entrance";
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i].id;
      if (sectionT[id] != null && t + 0.01 >= sectionT[id]) current = id;
    }
    if (current === lastTab) return;
    lastTab = current;
    const buttons = document.querySelectorAll(".tabs button");
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle("is-active", buttons[i].dataset.go === current);
    }
  }

  function scrollToSection(id) {
    const t = sectionT[id] != null ? sectionT[id] : 0;
    if (reduced) {
      const el = document.getElementById("flat-" + id);
      if (el) el.scrollIntoView({ behavior: "auto", block: "start" });
      return;
    }
    cancelGlide();
    const from = cameraT;
    const dist = Math.abs(t - from) * pathLen;
    const dur = Math.min(2200, Math.max(700, (dist / 9) * 1000));
    if (dist < 0.05) {
      targetT = t;
      kickRender();
      return;
    }
    glide = { from, to: t, t0: performance.now(), dur };
    kickRender();
  }

  function buildFlat() {
    const intro = flat.querySelector(".flat-intro");
    // keep intro, append sections
    const existing = flat.querySelectorAll(".flat-section, .flat-exit-block");
    existing.forEach((n) => n.remove());
    SECTIONS.forEach((sec) => {
      if (sec.id === "entrance") return;
      const wrap = document.createElement("section");
      wrap.className = "flat-section";
      wrap.id = "flat-" + sec.id;
      const h = document.createElement("h2");
      h.textContent = sec.wall || sec.label;
      wrap.appendChild(h);
      if (sec.id === "contact") {
        const p = document.createElement("p");
        p.textContent = "Recruiting for biomedical or technical sales, or want to talk about Fold-Out-Fit?";
        const nav = document.createElement("div");
        nav.className = "flat-exit";
        nav.innerHTML = `<a href="/contact/">Let’s connect</a><a href="/">Back to the main site</a>`;
        wrap.append(p, nav);
        wrap.classList.add("flat-exit-block");
        flat.appendChild(wrap);
        return;
      }
      const grid = document.createElement("div");
      grid.className = "flat-grid";
      WORKS.filter((w) => w.section === sec.id).forEach((work) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "flat-card";
        btn.dataset.open = work.id;
        const meta = [work.no, work.date, work.place].filter(Boolean).join(" · ");
        btn.innerHTML = `<div class="thumb">${visualHTML(work, true)}</div>
          <div class="copy"><h3>${escapeHtml(work.title)}</h3>${meta ? `<p>${escapeHtml(meta)}</p>` : ""}${work.line ? `<p>${escapeHtml(work.line)}</p>` : ""}</div>`;
        grid.appendChild(btn);
      });
      wrap.appendChild(grid);
      flat.appendChild(wrap);
    });
  }

  const workById = Object.fromEntries(WORKS.map((w) => [w.id, w]));

  function fillLightbox(work) {
    const visual = document.getElementById("lb-visual");
    const kicker = document.getElementById("lb-kicker");
    const title = document.getElementById("lb-title");
    const place = document.getElementById("lb-place");
    const desc = document.getElementById("lb-desc");
    kicker.textContent = work.no || (work.section ? work.section : "");
    title.textContent = work.title;
    place.textContent = [work.date, work.place].filter(Boolean).join(" · ");
    desc.textContent = work.line || "";
    const gallery = work.gallery || (work.image ? [{ src: work.image, alt: work.alt }] : []);
    if (gallery.length) {
      const first = gallery[0];
      visual.innerHTML = `<img src="${ASSET + first.src}" alt="${escapeHtml(first.alt || work.title)}">` +
        (gallery.length > 1
          ? `<div class="lb-thumbs">${gallery.map((g, i) =>
              `<button type="button" data-src="${ASSET + g.src}" data-alt="${escapeHtml(g.alt || "")}" class="${i === 0 ? "is-on" : ""}"><img src="${ASSET + g.src}" alt=""></button>`
            ).join("")}</div>`
          : "");
    } else {
      visual.innerHTML = visualHTML(work, false);
    }
  }

  function openLight(id) {
    const work = workById[id];
    if (!work) return;
    lightIndex = WORKS.findIndex((w) => w.id === id);
    fillLightbox(work);
    if (typeof lightbox.showModal === "function") {
      if (!lightbox.open) lightbox.showModal();
    } else lightbox.setAttribute("open", "");
  }

  function closeLight() {
    lightSwipe = null;
    if (typeof lightbox.close === "function" && lightbox.open) lightbox.close();
    else lightbox.removeAttribute("open");
  }

  function lightPrev() {
    if (!WORKS.length) return;
    const i = lightIndex < 0 ? 0 : lightIndex;
    openLight(WORKS[(i - 1 + WORKS.length) % WORKS.length].id);
  }

  function lightNext() {
    if (!WORKS.length) return;
    const i = lightIndex < 0 ? -1 : lightIndex;
    openLight(WORKS[(i + 1) % WORKS.length].id);
  }

  function onLightPointerDown(e) {
    if (!lightOpen()) return;
    if (e.target.closest(".lb-close, .lb-nav, .lb-thumbs, a, button")) return;
    lightSwipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  function onLightPointerUp(e) {
    if (!lightSwipe || e.pointerId !== lightSwipe.id) return;
    const dx = e.clientX - lightSwipe.x;
    const dy = e.clientY - lightSwipe.y;
    lightSwipe = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) lightNext();
    else lightPrev();
  }

  function onClick(e) {
    const thumb = e.target.closest(".lb-thumbs button");
    if (thumb) {
      const img = document.querySelector("#lb-visual > img");
      if (img) {
        img.src = thumb.dataset.src;
        img.alt = thumb.dataset.alt || "";
      }
      thumb.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("is-on", b === thumb));
      return;
    }
    if (e.target.closest(".lb-prev")) {
      lightPrev();
      return;
    }
    if (e.target.closest(".lb-next")) {
      lightNext();
      return;
    }
    const open = e.target.closest("[data-open]");
    if (open) {
      openLight(open.dataset.open);
      return;
    }
    if (e.target.closest(".lb-close") || e.target === lightbox) closeLight();
  }

  function initNav() {
    document.querySelectorAll(".tabs button, .wordmark").forEach((el) => {
      el.addEventListener("click", (e) => {
        const id = el.dataset.go || "entrance";
        if (el.tagName === "A") e.preventDefault();
        scrollToSection(id);
      });
    });
  }

  function init() {
    buildFlat();
    if (reduced) {
      flat.hidden = false;
      stage.hidden = true;
      track.style.display = "none";
      document.documentElement.classList.remove("is-walking");
    } else {
      flat.hidden = true;
      const start = () => {
        build3D();
        if (renderer) bindWalkInput();
      };
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(start, start);
      else start();
      window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(onResize, 120);
      });
    }
    initNav();
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeLight();
    });
    if (lightbox) {
      lightbox.addEventListener("pointerdown", onLightPointerDown);
      lightbox.addEventListener("pointerup", onLightPointerUp);
      lightbox.addEventListener("pointercancel", () => { lightSwipe = null; });
    }
  }

  window.__gallery = {
      openLight: (id) => openLight(id),
      closeLight,
      WORKS,
      clickableIds: () => {
        const ids3d = new Set();
        clickables.forEach((o) => { if (o.userData && o.userData.id) ids3d.add(o.userData.id); });
        const idsDom = new Set();
        document.querySelectorAll("[data-open]").forEach((el) => { if (el.dataset.open) idsDom.add(el.dataset.open); });
        const all = new Set([...ids3d, ...idsDom]);
        return {
          works: WORKS.length,
          placed: workPlaced.length,
          clickable3d: ids3d.size,
          clickableDom: idsDom.size,
          missing3d: WORKS.filter((w) => !ids3d.has(w.id)).map((w) => w.id),
          missingDom: WORKS.filter((w) => !idsDom.has(w.id)).map((w) => w.id)
        };
      },
      project: (id) => {
        const w = (id && workPlaced.find((x) => x.id === id)) || workPlaced[0];
        if (!w || !camera || !renderer) return null;
        const v = new THREE.Vector3(w.x, w.y, w.z).project(camera);
        const r = renderer.domElement.getBoundingClientRect();
        return {
          id: w.id,
          clientX: r.left + (v.x * 0.5 + 0.5) * r.width,
          clientY: r.top + (-v.y * 0.5 + 0.5) * r.height,
          visible: v.z > 0 && v.z < 1
        };
      },
      sectionT: () => sectionT,
      progress: () => ({ t: cameraT, target: targetT }),
      goto: (t, immediate) => {
        cancelGlide();
        targetT = clamp01(t);
        if (immediate) {
          cameraT = targetT;
          applyCamera(true, 0);
          if (renderer && scene && camera) renderer.render(scene, camera);
        } else kickRender();
      },
      snap: () => {
        cameraT = targetT;
        applyCamera(true, 0);
        if (renderer && scene && camera) renderer.render(scene, camera);
      },
      measure: () => {
        if (!camera || !workPlaced.length) return null;
        const t = cameraT;
        let best = workPlaced[0], bestAbs = 99;
        workPlaced.forEach((w) => {
          const ds = (w.t - t) * pathLen;
          if (ds > -0.4 && Math.abs(ds - 2.2) < bestAbs) {
            bestAbs = Math.abs(ds - 2.2);
            best = w;
          }
        });
        const v = new THREE.Vector3(best.x, best.y + cfg.frameH / 2, best.z).project(camera);
        const v2 = new THREE.Vector3(best.x, best.y - cfg.frameH / 2, best.z).project(camera);
        const frac = Math.abs(v.y - v2.y) / 2;
        return {
          t, pathLen, angle: cfg.totalAngle, radius: cfg.radius,
          works: workPlaced.length, hallW: cfg.hallW, frameH: cfg.frameH,
          nearestT: best.t, nearestD: (best.t - t) * pathLen, heightFrac: frac
        };
      }
    };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
