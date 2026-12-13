/*
 * Campus Hub content. Everything here was read from public pages (links are on every item) on `checkedOn`.
 * Nothing is invented: if an item has no `url`, it has no page to link to. The college site had no upcoming events when this
 * was last checked, so `upcoming` is empty on purpose: add real ones here as they are announced.
 */
export const hubMeta = { checkedOn: '2026-12-13', source: 'sjec.ac.in' };

// { title, date: 'YYYY-MM-DD', dateLabel, venue?, description?, image?, url }
export const upcoming = [];

const IMG = 'https://sjec.ac.in/storage/events/';
export const pastEvents = [
  { title: 'SJEC Industry Conclave calls for closer ties between colleges, industry and start-ups', date: '2026-12-03', dateLabel: '3 Dec 2026', tag: 'Industry', image: `${IMG}1796381549_6b129b6dd90f8.jpg`, url: 'https://sjec.ac.in/events/sjec-industry-conclave-calls-for-closer-ties-between-colleges-industry-and-start-ups', description: 'A campus conclave on industry-academia collaboration, regional start-ups and industry-linked student projects.' },
  { title: 'Hostel Rang De 2026', date: '2026-10-31', dateLabel: '31 Oct 2026', tag: 'Student life', image: `${IMG}1793617420_6ae86e0c72f2b.jpg`, url: 'https://sjec.ac.in/events/hostel-rang-de-2026', description: 'A hostel celebration at the basketball court near Student Square, with cultural performances and student activities.' },
  { title: 'Inaugural of First Year Classes and Engineers Day Celebration', date: '2026-09-15', dateLabel: '15 Sep 2026', tag: 'Academic', image: `${IMG}1790136553_6ab350e9be6ea.png`, url: 'https://sjec.ac.in/events/inaugural-of-first-year-classes-and-engineers-day-celebration' },
  { title: 'Founder Connect Session', date: '2026-09-01', dateLabel: '1 Sep 2026', tag: 'Industry', image: `${IMG}1788433218_6a995342715ef.jpg`, url: 'https://sjec.ac.in/events/founder-connect-session' },
  { title: 'Twenty First Graduation Ceremony', date: '2026-08-29', dateLabel: '29 Aug 2026', tag: 'Ceremony', image: `${IMG}1788155689_6a9517293070c.jpeg`, url: 'https://sjec.ac.in/events/twenty-first-graduation-ceremony', description: 'Held in the Kalam Auditorium in two sessions. Degrees went to 570 BE graduates and 2 Ph.D. awardees of the Class of 2026.' },
  { title: 'Student Induction Programme (SIP) 2026–27', date: '2026-08-18', dateLabel: '18 Aug 2026', tag: 'Academic', image: `${IMG}1790136069_6ab34f051d9ea.png`, url: 'https://sjec.ac.in/events/student-induction-programme-sip-2026-27' },
  { title: 'Awareness Program on the Graduate Aptitude Test in Engineering (GATE)', date: '2026-08-10', dateLabel: '10 Aug 2026', tag: 'Academic', image: `${IMG}1786552049_6a7c9ef110cba.jpg`, url: 'https://sjec.ac.in/events/awareness-program-on-the-graduate-aptitude-test-in-engineering-gate' },
  { title: 'Industry Interaction Session on “HR Interviews and Recruitment Readiness”', date: '2026-08-07', dateLabel: '7 Aug 2026', tag: 'Placement', image: `${IMG}1786552426_6a7ca06a7b16c.jpg`, url: 'https://sjec.ac.in/events/industry-interaction-session-on-hr-interviews-and-recruitment-readiness' },
  { title: 'Talk on “Planning Your Global Education Journey”', date: '2026-07-23', dateLabel: '23 Jul 2026', tag: 'Academic', image: `${IMG}1786551549_6a7c9cfd4e350.jpg`, url: 'https://sjec.ac.in/events/talk-on-planning-your-global-education-journey' },
];

// TIARA, the college's national techno-cultural fest. Facts are from the college site and local news reports (linked).
export const fests = [
  {
    year: 2026, name: 'TIARA ’26', theme: 'Tech, Talent & Triumph', dateLabel: '6–7 Oct 2026', venue: 'SJEC basketball court and campus',
    highlights: [
      'More than 25 events across technical, non-technical, cultural and mega categories, with prizes worth ₹5,00,000.',
      'Inaugurated on 6 October with the unveiling of the TIARA ’26 logo.',
      'Closed with an awards ceremony and a DJ night with DJ Neel Chhabra.',
      'In the non-engineering segment St Aloysius College took the championship and SDM College of Business Management was runner-up.',
    ],
    links: [
      { label: 'Official fest site', url: 'https://www.tiarasjec.com/' },
      { label: 'Announcement', url: 'https://sjec.ac.in/announcements' },
      { label: 'Closing report', url: 'https://newskarnataka.com/mangaluru/tiara-2026-concludes-with-awards-and-dj-night-at-sjec/08102026/' },
    ],
  },
  {
    year: 2025, name: 'TIARA ’25', dateLabel: '13–14 Nov 2025', venue: 'SJEC campus',
    highlights: [
      'A two-day fest of technical, non-technical and cultural events with participants from across the region.',
      'Student convenors led the organising team with staff convenors from the college.',
    ],
    links: [{ label: 'Inauguration report', url: 'https://newskarnataka.com/mangaluru/st-joseph-engineering-college-sjec-hosts-grand-inaugural-of-tiara25-techno-cultural-fest/13112025/' }],
  },
  {
    year: 2024, name: 'TIARA 2024', dateLabel: 'Concluded 11 May 2024', venue: 'SJEC basketball court',
    highlights: [
      'A three-day techno-cultural fest that ended with an award ceremony and a DJ night.',
      'In the non-engineering category SDM College of Business Management won the overall championship, with St Agnes College as runner-up.',
    ],
    links: [{ label: 'Closing report', url: 'https://newskarnataka.com/mangaluru/techno-cultural-fest-tiara-2024-successfully-concludes-at-sjec/14052024/' }],
  },
  {
    year: 2023, name: 'TIARA 2023', dateLabel: '23–25 Mar 2023', venue: 'SJEC campus ground',
    highlights: [
      'Opened with an air show by the college Aero Club.',
      'NMAMIT, Nitte won the overall engineering championship, and Sahyadri College of Engineering and Management were overall runners-up.',
    ],
    links: [{ label: 'Closing report', url: 'https://catholictime.com/news1/mangalore-diocese-news/10911-national-level-techno-cultural-fest-tiara-2023-successfully-concludes-at-st-joseph-engineering-college' }],
  },
];

export const videos = [
  { title: 'TIARA’24: behind the scenes and day 1', note: 'Student-made video from the 2024 fest', url: 'https://www.youtube.com/watch?v=_d3SB2BSThQ', videoId: '_d3SB2BSThQ' },
  { title: 'St Joseph Engineering College documentary 2025', note: 'Campus, programmes and student life', url: 'https://www.youtube.com/watch?v=IhF6By390zE', videoId: 'IhF6By390zE' },
];

export const channels = [
  { label: 'SJEC on YouTube', note: 'Official channel, more videos and live streams', url: 'https://www.youtube.com/channel/UCUI7tBByrJ-T1cdN_CrifIg' },
  { label: 'Photo gallery', note: 'Official college gallery', url: 'https://sjec.ac.in/gallery' },
  { label: 'TIARA on Instagram', note: 'Fest updates and reels', url: 'https://www.instagram.com/tiarasjec/' },
];

export const news = [
  { title: 'TIARA ’26 national-level techno-cultural fest', date: 'Oct 2026', url: 'https://sjec.ac.in/announcements', summary: 'Theme “Tech, Talent & Triumph”, 6–7 October 2026.' },
  { title: 'Students complete an international project on ArduPilot Mission Planner', date: 'Nov–Dec 2025', url: 'https://sjec.ac.in/announcements', summary: 'Four students worked with the UAS Program at Kansas State University.' },
  { title: 'HiveLink and Astraios projects with Sheffield Hallam University', date: 'Nov–Dec 2025', url: 'https://sjec.ac.in/announcements', summary: 'First phase of an IoT smart-beekeeping project and a planetary-rover control project.' },
  { title: 'Winter internship and aircraft design and rocketry workshops', date: 'Nov 2025–Jan 2026', url: 'https://sjec.ac.in/announcements', summary: 'Registration was open for a winter internship, lateral entry and two workshops.' },
  { title: 'Aero Club receives drone components from Ninetron Tech', date: 'Oct–Nov 2025', url: 'https://sjec.ac.in/announcements', summary: 'Components worth ₹1.28 lakh, after the club ranked first in India in a SAEINDIA challenge.' },
  { title: 'Runner-up for “Excellence in Energy Management”', date: 'Oct–Nov 2025', url: 'https://sjec.ac.in/announcements', summary: 'FKCCI India CSR & Sustainability Awards 2025.' },
];

export const services = [
  { title: 'Official announcements', note: 'News, notices and event updates', url: 'https://sjec.ac.in/announcements' },
  { title: 'Examination section', note: 'Exam information and updates', url: 'https://sjec.ac.in/examination-section' },
  { title: 'Scheme & syllabus', note: 'Published schemes and syllabi', url: 'https://sjec.ac.in/scheme-syllabus' },
  { title: 'Research & innovation', note: 'SJEC research site', url: 'https://sites.google.com/sjec.ac.in/sjecresearch/home' },
  { title: 'Events archive', note: 'All events on the college site', url: 'https://sjec.ac.in/events' },
];

// The AI Companion reads the hub as plain sections.
export const campusHubSections = [
  { key: 'upcoming', title: 'Upcoming events', items: upcoming.length ? upcoming.map((e) => ({ title: e.title, date: e.dateLabel, description: e.description || '', sourceUrl: e.url })) : [{ title: 'No upcoming events published', date: `Checked ${hubMeta.checkedOn}`, description: 'sjec.ac.in lists no upcoming events right now.' }] },
  { key: 'past', title: 'Recent events', items: pastEvents.map((e) => ({ title: e.title, date: `${e.dateLabel} · Completed`, description: e.description || '', sourceUrl: e.url })) },
  { key: 'fests', title: 'TIARA fest archive', items: fests.map((f) => ({ title: `${f.name}${f.theme ? ` (${f.theme})` : ''}`, date: f.dateLabel, description: f.highlights.join(' '), sourceUrl: f.links[0].url })) },
  { key: 'services', title: 'Notices and student services', items: services.map((s) => ({ title: s.title, description: s.note, sourceUrl: s.url })) },
];
