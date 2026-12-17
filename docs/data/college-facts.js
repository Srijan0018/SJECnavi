/*
 * Verified facts about SJEC for the AI Companion. Every entry was read from the official website on the
 * date in `checkedOn` and carries the page it came from. Nothing here is guessed: where the site does not
 * publish something (fee amounts, hostel warden numbers, bus fees, seat counts) it is listed in `gaps` so the
 * Companion says so and points to the right page instead of inventing an answer.
 *
 * To add or fix a fact: edit this file, keep the `source`, and run `npm test` (the tests reject entries without one).
 * `tags` are extra words people use for the topic, in English, Hindi and Kannada, to help the search find it.
 */
export const factsMeta = { checkedOn: '2026-12-17', site: 'https://sjec.ac.in' };

const S = (path) => ({ label: `sjec.ac.in/${path}`, url: `https://sjec.ac.in/${path}` });

export const facts = [
  {
    id: 'about',
    title: 'About SJEC',
    text: 'St Joseph Engineering College (SJEC) is in Vamanjoor, Mangaluru, Karnataka 575028. It was established in 2002 and is run by the Diocese of Mangalore (Social Action Department trust). It is an autonomous institute affiliated to Visvesvaraya Technological University (VTU), Belagavi, and is approved by AICTE. The UGC granted autonomous status in 2021.',
    tags: 'about college located location where situated place history established founded autonomous vtu aicte trust diocese management कॉलेज के बारे में स्थापना ಕಾಲೇಜು ಬಗ್ಗೆ ಸ್ಥಾಪನೆ',
    source: S('about-us'),
  },
  {
    id: 'accreditation',
    title: 'Accreditation and rankings',
    text: 'SJEC has an A+ grade from NAAC. The NBA has fully accredited the BE programmes in Civil, Mechanical, Electronics and Communication, and Electrical and Electronics Engineering, and also the MBA. Pages for NAAC, NBA, NIRF and IQAC are linked from the official website.',
    tags: 'naac nba nirf iqac accreditation grade ranking accredited मान्यता ಮಾನ್ಯತೆ',
    source: S('about-us'),
  },
  {
    id: 'numbers',
    title: 'SJEC in numbers',
    text: 'The official home page shows 3,400+ students, 149+ faculty and 6,224+ alumni. The college has used outcome-based education (OBE) since 2011. The CET code for admissions is E129; the PGCET codes are B300 for MBA and C484 for MCA.',
    tags: 'sjec students student study studying faculty alumni strength how many number total cet code pgcet छात्र संख्या ವಿದ್ಯಾರ್ಥಿಗಳು ಸಂಖ್ಯೆ',
    source: S(''),
  },
  {
    id: 'contact',
    title: 'Main contact details',
    text: 'Address: St Joseph Engineering College, Vamanjoor, Vamanjoor Post, Mangaluru, Karnataka 575028. Phone: +91 824 2868100 or +91 824 2263753 (9:00 am to 5:00 pm). Email: sjec@sjec.ac.in. Campus enquiry lines: +91 824 2263753, 2263754 and 2263755.',
    tags: 'contact phone number email address reach call enquiry संपर्क फोन पता ಸಂಪರ್ಕ ಫೋನ್ ವಿಳಾಸ',
    source: S('contact-us'),
  },
  {
    id: 'contact-admissions',
    title: 'Admissions office contact',
    text: 'Admissions email: admissions@sjec.ac.in. Phones: +91 9972932972, +91 9972695974, +91 824 2868155 and +91 824 2868106 (9:00 am to 5:00 pm).',
    tags: 'admission admissions apply contact phone email office प्रवेश दाखिला ಪ್ರವೇಶ',
    source: S('contact-us'),
  },
  {
    id: 'contact-offices',
    title: 'Contacts for accounts, exams, placement, hostel and transport',
    text: 'Accounts (fee payment): +91 9591651483, +91 824 2868171 or 2868109, accounts@sjec.ac.in. Exam section: +91 824 2868152 or 2868138, exams@sjec.ac.in. Placement office: +91 824 2868149, 2868154 or +91 9008752809. Hostel: +91 824 2868166 or +91 7349052644, hostels.office@sjec.ac.in. Transport: +91 824 2868157.',
    tags: 'accounts fee payment exam examination placement hostel transport bus phone email contact office फीस परीक्षा प्लेसमेंट हॉस्टल ಶುಲ್ಕ ಪರೀಕ್ಷೆ ಪ್ಲೇಸ್‌ಮೆಂಟ್ ಹಾಸ್ಟೆಲ್',
    source: S('contact-us'),
  },
  {
    id: 'leadership',
    title: 'Principal, Director and Assistant Director',
    text: 'Principal: Dr Rio D\'Souza (B.E, M.Tech, ADAB, Ph.D), phones +91 824 2868103 and 2868104, principal@sjec.ac.in. Director: Rev. Fr Wilfred Prakash D\'Souza, phones +91 824 2868102 and 2868108. Assistant Director: phones +91 824 2868165 and 2868166. The Principal\'s and Director\'s rooms are on the first floor of the Administrative Block according to the campus map plans, which are not verified.',
    tags: 'principal director assistant head of college who is the principal प्राचार्य निदेशक प्रिंसिपल ಪ್ರಾಂಶುಪಾಲ ನಿರ್ದೇಶಕ',
    source: S('principal'),
    places: ['ADMIN-1-10', 'ADMIN-1-07'],
  },
  {
    id: 'programmes-ug',
    title: 'Undergraduate programmes',
    text: 'B.E. programmes: Artificial Intelligence and Machine Learning; Civil; Computer Science; Computer Science and Engineering (Data Science); Computer Science and Business Systems; Electrical and Electronics; Electronics and Communication; Electronics Engineering (VLSI Design and Technology); Mechanical. Other bachelor\'s programmes: BBA, BCA, and Robotics and Automation. Admission to B.E. uses the CET code E129.',
    tags: 'courses branches programmes ug undergraduate btech be degrees cse ece eee mech civil aiml bba bca robotics कोर्स शाखा पाठ्यक्रम ಕೋರ್ಸ್ ವಿಭಾಗ ಶಾಖೆ',
    source: S('undergraduate'),
  },
  {
    id: 'programmes-pg',
    title: 'Postgraduate programmes and PhD',
    text: 'Postgraduate departments: MBA, MBA in Innovation, Entrepreneurship and Venture Development (MBA-IEV), and MCA. The college also lists a PhD programme. PGCET codes: MBA B300, MCA C484.',
    tags: 'pg postgraduate mba mca phd masters courses एमबीए एमसीए ಎಂಬಿಎ ಎಂಸಿಎ',
    source: S('postgraduate'),
  },
  {
    id: 'admission-process',
    title: 'Admission process',
    text: 'The undergraduate page names the CET code E129 and links to KCET ranking cut-offs, scholarships and admission statistics. It does not publish eligibility rules, seat counts or application dates in text. To apply or ask questions, contact the admissions office (admissions@sjec.ac.in) or use the admission enquiry form on sjec.ac.in/undergraduate.',
    tags: 'admission apply eligibility kcet cutoff cut-off rank seats how to join application प्रवेश आवेदन ಪ್ರವೇಶ ಅರ್ಜಿ',
    source: S('undergraduate'),
  },
  {
    id: 'fees',
    title: 'College and hostel fees',
    text: 'The fee amounts are not written on the website. The page sjec.ac.in/college-hostel-fees links PDF files for the College Fee Structure and for the 2026-27 Gents and Ladies Hostel fees. For fee questions or payment, contact the accounts office: accounts@sjec.ac.in, +91 824 2868171 or 2868109.',
    tags: 'fee fees tuition cost payment pay hostel fee structure scholarship फीस शुल्क ಶುಲ್ಕ ಫೀಸ್',
    source: S('college-hostel-fees'),
  },
  {
    id: 'hostel',
    title: 'Hostels',
    text: 'There are two hostels, one for boys and one for girls, kept separate. Rooms are single-seater or double-seater, and each student gets a cot, cupboard, study table and chair. Each hostel has a warden and a staff in-charge, a separate mess, and a study hall. A visiting doctor and the campus dispensary serve hostel students; serious cases go to Father Muller Medical College Hospital. Capacity, timings and rules are not published on the page. Hostel office: +91 824 2868166 or +91 7349052644, hostels.office@sjec.ac.in. The campus map shows the Saint Joseph Gents Hostel and the Girls Hostel (Ladies Residence).',
    tags: 'hostel hostels accommodation stay room mess warden boys girls ladies gents residence हॉस्टल छात्रावास आवास ಹಾಸ್ಟೆಲ್ ವಸತಿ ನಿಲಯ',
    source: S('hostels'),
    places: ['GENTSHOSTEL-ENT', 'GIRLSHOSTEL-ENT'],
  },
  {
    id: 'library',
    title: 'Central Library: hours and rules',
    text: 'Opening hours: Monday to Friday 8:00 am to 8:00 pm; Saturday 8:00 am to 5:00 pm; Sundays and public holidays 9:00 am to 1:00 pm; during university examinations every day 8:00 am to 10:00 pm; in vacations Monday to Saturday 8:30 am to 5:15 pm. Silence is required. Bags, books, coats, mobiles, umbrellas and caps are not allowed inside, and eating, sleeping and smoking are prohibited. One borrower card allows one book at a time; overdue fine is Rs 5 a day for the first three days and Rs 10 a day for the next three. Lost or damaged books must be replaced or paid for at double the cost. Librarian: Dr Felcy D\'Souza, felcyd@sjec.ac.in. The library has no separate phone number listed.',
    tags: 'library timings hours open close books borrow issue fine rules librarian reading पुस्तकालय लाइब्रेरी समय ಗ್ರಂಥಾಲಯ ಲೈಬ್ರರಿ ಸಮಯ',
    source: S('central-library'),
  },
  {
    id: 'library-collection',
    title: 'Central Library: collection and e-resources',
    text: 'As of 31 March 2026 the library lists 54,633 books, 60,900+ e-books, 104 print journals, 25,274+ online journals and 35 online databases. E-resources include ScienceDirect, IEEE Xplore, Taylor and Francis, Emerald, ProQuest, O\'Reilly, DELNET, NDLI, Shodhganga and Turnitin, with remote access and a web OPAC. Facilities include 22 computers, printing, photocopying, scanning, spiral binding and Wi-Fi. Seating capacity is not published.',
    tags: 'library books journals ebooks e-resources ieee databases opac collection computers wifi पुस्तकें ಪುಸ್ತಕಗಳು',
    source: S('central-library'),
  },
  {
    id: 'placement',
    title: 'Placements',
    text: 'The Placement Office links the college with recruiters, arranges campus interviews for eligible pre-final and final-year students, and offers pre-placement training and career counselling. The home banner shows 380+ offers, 72+ recruiters and a highest package of 22.7 LPA "in recent years"; the page does not say which year each figure is for, and it gives no average package. Recruiters named in its tables include Infosys, TCS, Cognizant, Accenture, Wipro, Tech Mahindra, SAP, HP, Bosch and Toyota Kirloskar Motor. The process has six steps: pre-placement talk, aptitude or technical test, group discussion, technical interview, HR interview and offer letter. Contact: Ms Diana Monteiro, Training, Placement and Collaborations Officer, placement_sjec@sjec.ac.in, +91 9008752809 or 0824-2263763.',
    tags: 'placement placements jobs recruiters companies package salary lpa campus recruitment training career प्लेसमेंट नौकरी ಪ್ಲೇಸ್‌ಮೆಂಟ್ ಉದ್ಯೋಗ',
    source: S('placement'),
  },
  {
    id: 'bus',
    title: 'College bus routes',
    text: 'The page lists morning pickups; every route reaches SJEC at 8:45 am. Route 1 Puttur 7:15 am; Route 1A Vitla Church 7:20 am; Route 2 Madanthyar 7:20 am; Route 3 Kinnigoli 7:30 am; Route 4 Karkala 7:30 am; Route 6 Deralakatte 7:55 am; Route 7 Kodical Junction 8:00 am; Route 8 Highland Hospital 7:55 am; Route 9 Mannagudda 8:00 am; Route 10 Balmatta 8:00 am. There is no Route 5 listed. Evening timings and bus fees are not published. Transport office: +91 824 2868157.',
    tags: 'bus transport route routes pickup college bus timing puttur karkala kinnigoli deralakatte mannagudda balmatta बस परिवहन रूट ಬಸ್ ಸಾರಿಗೆ ಮಾರ್ಗ',
    source: S('college-bus'),
  },
  {
    id: 'dispensary',
    title: 'Dispensary and medical help',
    text: 'The campus dispensary has a consultation room, treatment room and nursing counter, with 4 beds for rest and local treatment, first aid, and an oxygen cylinder. Campus doctor: Dr Prashanth Raj, consultation 12:30 pm to 2:00 pm and 8:30 pm to 9:30 pm, and available for emergencies at all times (he lives on campus). A day nurse works 8:30 am to 5:15 pm and night nurses 6:00 pm to 6:00 am. Regular medicines are given free to campus residents. Serious cases go to Father Muller Medical College Hospital, about 15 minutes away. No dispensary phone number is published; call the college on +91 824 2868100. For an emergency anywhere, call 112.',
    tags: 'dispensary doctor medical health clinic nurse first aid emergency sick hospital medicine डॉक्टर दवाखाना स्वास्थ्य ಡಾಕ್ಟರ್ ಆರೋಗ್ಯ ಔಷಧ',
    source: S('dispensary'),
  },
  {
    id: 'canteen',
    title: 'Canteen',
    text: 'The official page says the canteen serves hygienic food at reasonable prices, with separate vegetarian and non-vegetarian sections, and can seat nearly 250 students at a time. Timings and an operator are not published. The campus map shows the Canteen (with Punjab National Bank) and Lassi Corner (Food Court). Menu prices in this app are estimates.',
    tags: 'canteen cafeteria food court mess eat lunch capacity कैंटीन खाना ಕ್ಯಾಂಟೀನ್ ಊಟ',
    source: S('canteen'),
    places: ['CANTEENMAIN-ENT', 'CANTEEN-ENT'],
  },
  {
    id: 'departments',
    title: 'Departments',
    text: 'Engineering and degree departments: AI and ML, Computer Science, Computer Science (Data Science), Computer Science and Business Systems, Electronics and Communication, Electronics (VLSI), Electrical and Electronics, Mechanical, Civil, Robotics and Automation, BBA and BCA. Postgraduate: MBA, MBA-IEV and MCA. Basic sciences: Physics, Mathematics, Chemistry and Humanities.',
    tags: 'departments department branches list which departments विभाग ಇಲಾಖೆ ವಿಭಾಗಗಳು',
    source: S(''),
  },
  {
    id: 'student-life',
    title: 'Clubs, bodies and services for students',
    text: 'Student bodies and units listed on the website include IEEE, ISTE, CSI, the NCC unit, NSS and Youth Red Cross, sports, a counselling centre, the central computer centre, an alumni portal (alumni.sjec.ac.in) and green initiatives. The annual techno-cultural fest is TIARA.',
    tags: 'clubs ncc nss ieee iste csi sports counselling counseling computer centre alumni student life activities क्लब खेल ಕ್ಲಬ್ ಕ್ರೀಡೆ',
    source: S(''),
  },
  {
    id: "vision-mission",
    title: "Vision, mission and core values",
    text: "SJEC's vision is to be a global premier institution of professional education and research. Its mission is to give deserving students from all communities, especially Christian students, access to quality professional education; to deliver curricula that meet national and global needs through student-centric learning; to attract, develop and retain strong faculty and technical staff; to build modern infrastructure for teaching and research; to support all-round development through links with alumni, academia and industry; and to strengthen the college's Educational Social Responsibilities. The five core values are Service, Excellence, Accountability, Continuous Adaptation and Collaboration.",
    tags: "vision mission motto values purpose aim goal core values ದೃಷ್ಟಿ ಧ್ಯೇಯ दृष्टि मिशन ध्येय",
    source: S("vision-mission"),
  },
  {
    id: "intake",
    title: "Seats (intake) in each programme",
    text: "The seat intake listed for 2025-26 is: BE Computer Science and Engineering 240; Electronics and Communication 120; Mechanical 120; Electrical and Electronics 60; Civil 60; AI and ML 60; Computer Science and Business Systems 60; CSE (Data Science) 60; Electronics (VLSI Design and Technology) 60, which is new this year. That is 840 BE seats in total, plus 123 lateral-entry seats. For postgraduate programmes: MBA 120, MCA 120 and MBA (Innovation, Entrepreneurship and Venture Development) 30, which is 270 in total. The BE total was 780 in 2024-25 and 720 in 2022-23.",
    tags: "seats intake seat count how many seats capacity branch cse ece mech civil mba mca lateral entry admission statistics सीटें प्रवेश क्षमता ಸೀಟುಗಳು ಪ್ರವೇಶ",
    source: S("admission-statistics"),
  },
  {
    id: "scholarships",
    title: "Scholarships and education loans",
    text: "SJEC's scholarships page points students to several schemes. Central: the National Scholarship Portal (scholarships.gov.in) with schemes such as the Central Sector scheme (Class XII above 80%, family income up to Rs 4.5 lakh) and schemes for students with disabilities. AICTE: Pragati for girls, Saksham for differently abled students, Swanath, Yashasvi and Saraswati (female first-year BBA and BCA students). State: the State Scholarship Portal for students admitted through CET, plus Prathibha Puraskar and Kittur Rani Chennamma Puraskar for eligible girls, and a defence-service scholarship. Others: Mangaluru City Corporation awards, the Karnataka Labour Welfare Board, SBI Asha, LIC Golden Jubilee, Foundation For Excellence, Kotak Kanya, Amazon Future Engineer and Reliance Foundation. Education loans include KEA and nationalised-bank loans up to Rs 5 lakh for CET students, ARIVU and the D. Devaraja Urs scheme. Each scheme has its own income limits and deadlines, so check its portal. For help, contact admissions@sjec.ac.in or +91 824 2263753.",
    tags: "scholarship scholarships financial aid loan nsp aicte income waiver fee concession education loan छात्रवृत्ति ಸ್ಕಾಲರ್‌ಶಿಪ್ ವಿದ್ಯಾರ್ಥಿವೇತನ",
    source: S("scholarships"),
  },
  {
    id: "halls",
    title: "Auditoriums and conference halls",
    text: "SJEC has four main halls. Kalam Auditorium is on the 5th floor of Academic Block II, seats 1,000 and has Wi-Fi, LAN, a sound system and a projector screen; it is used for the TIARA fest, parent-teacher meets and pre-placement talks. Spoorthi Conference Hall is on the 7th floor of Academic Block III and seats 250, for conferences and faculty development programmes. Prerana Hall is on the ground floor of Academic Block III, seats 200, and is air-conditioned with a projector. Fr Fred Memorial Hall is in the basement of Academic Block I, seats 175 and is air-conditioned, for invited lectures and staff meetings. The website does not name a booking contact; use the main office line +91 824 2868100.",
    tags: "auditorium hall conference hall seminar hall kalam spoorthi prerana fred memorial capacity seating events ಸಭಾಂಗಣ सभागार ऑडिटोरियम",
    source: S("conference-hall"),
  },
  {
    id: "computer-centre",
    title: "Central Computer Centre, internet and Wi-Fi",
    text: "The Central Computer Centre runs the campus network and gives system administration and technical support, including software installation, server and computer set-up, and wired and wireless network monitoring. It is in the basement of Academic Block II. About 1,992 desktop computers are managed across the campus. Internet comes through a 1.5 Gbps leased line, and about 164 Wi-Fi access devices cover the campus. The campus also has 411 CCTV cameras. The head is Mr Joysun D Souza (joysund@sjec.ac.in). Opening hours are not published.",
    tags: "computer centre ccc wifi wi-fi internet network lab it support cctv bandwidth कंप्यूटर सेंटर वाईफाई ಕಂಪ್ಯೂಟರ್ ಸೆಂಟರ್ ವೈಫೈ",
    source: S("central-computer-centre"),
  },
  {
    id: "counselling",
    title: "Counselling Center",
    text: "The Counselling Center offers student counselling for mental wellness, soft skills and academic guidance. It helps students understand their strengths and weaknesses, supports those with learning or adjustment difficulties, and builds interpersonal skills. The counsellor and head is Ms Preetha Aroza (M.A. Counselling Psychology, PGDGC). Reach it at counselling@sjec.ac.in or 0824-2263753. Timings are not published.",
    tags: "counselling counseling counsellor mental health wellness stress anxiety support student help ಕೌನ್ಸೆಲಿಂಗ್ ಸಲಹೆ परामर्श काउंसलिंग",
    source: S("counselling-center"),
  },
  {
    id: "sports",
    title: "Sports facilities",
    text: "The campus has an athletics track (the site gives 400 m on one page and 200 m on another) with football, cricket, hockey and handball areas; volleyball and throwball courts; a kabaddi court; a netball and ball-badminton court; a basketball court on the quadrangle; and four outdoor shuttle badminton courts. Indoors there are table tennis, carom and chess, and the hostels have multi-gyms for men and women. There are separate changing rooms for boys and girls and a cycle path. Ms Vaneesha Vidya Rodrigues is Head of Department and Physical Education Director, and Mr Sudheer M is the Assistant Physical Education Director.",
    tags: "sports games ground playground gym football cricket volleyball basketball badminton table tennis track physical education pe fitness खेल जिम ಕ್ರೀಡೆ ಜಿಮ್",
    source: S("sports"),
  },
  {
    id: "ncc",
    title: "NCC (National Cadet Corps)",
    text: "SJEC has Naval and Air wings of the NCC, both started in 2020 with 50 cadets each, and an Army Wing sanctioned in June 2025. The Air wing is linked to 6 Kar Air Squadron NCC (Mangalore) and the Naval wing to 6 Kar Naval Unit NCC (Udupi). Naval and Air cadets train for three years, with a B certificate in the second year and a C certificate in the third. Training covers drill, adventure activities, camps, community service and parades. Officers include Mr Nandan BK (Air wing) and Mr Abhijith S (Naval wing). The site lists no NCC-specific phone; use +91 824 2868100.",
    tags: "ncc cadet army navy naval air wing parade camp certificate uniform एनसीसी ಎನ್‌ಸಿಸಿ",
    source: S("ncc-unit"),
  },
  {
    id: "nss",
    title: "NSS and Youth Red Cross",
    text: "The NSS and Youth Red Cross unit runs blood donation camps, an e-waste collection drive, a blood stem cell awareness and registration drive, road safety workshops, a walkathon against drugs, a human chain, outreach programmes and the Karnataka State Police Run. The NSS coordinator is Ms Prathibha K N. Contact nss@sjec.ac.in.",
    tags: "nss youth red cross blood donation volunteer social service community outreach एनएसएस ಎನ್‌ಎಸ್‌ಎಸ್",
    source: S("nss-youth-red-cross"),
  },
  {
    id: "idea-lab",
    title: "SJEC-AICTE IDEA Lab (makerspace)",
    text: "AICTE selected SJEC to set up an IDEA Lab in 2021. It covers over 5,000 sq ft with 23 machines and facilities, including laser cutting and engraving, a vinyl cutter, 3D printers and a 3D scanner, a wood CNC router, a PCB milling machine and reflow oven, electronics test equipment, welding and soldering stations, power tools and an IoT centre. It supports hands-on learning, prototyping and start-ups. SJEC students, faculty and staff can use it, and so can outside students, industry, start-ups and alumni. The chief mentor is the Principal, Dr Rio D'Souza, and the co-coordinator is Dr Vijay VS. The site does not give the room or building.",
    tags: "idea lab makerspace 3d printer laser cutter prototype workshop maker aicte innovation lab hardware ಐಡಿಯಾ ಲ್ಯಾಬ್",
    source: S("sjec-aicte-idea-lab"),
  },
  {
    id: "festo",
    title: "Festo Centre for Industrial Automation",
    text: "The Mechanical Engineering department runs the Festo Centre for Industrial Automation under SJEC's MoU with Festo. It gives hands-on training in pneumatics, hydraulics, PLC (Siemens S7-1200 kits), and factory and process automation for students, faculty and industry people. Festo provides certification, alone or jointly with SJEC. Four-week internships and support for WorldSkills and competitions are offered. The coordinators are Dr Binu K G and Dr Sudheer M.",
    tags: "festo automation plc pneumatics hydraulics mechatronics industrial automation training certification lab",
    source: S("festo-centre-for-industrial-automation"),
  },
  {
    id: "research",
    title: "PhD and research programmes",
    text: "SJEC offers PhD research, and the site names Physics, Chemistry, Mathematics and Humanities as PhD departments; an MSc Engineering by Research programme is also listed. Applicants need a master's degree in Engineering, Technology, Management or Science with at least 60% (up to 10% relaxation for SC/ST and other notified categories) and must pass a university-level research aptitude test valid for two years. Applicants with five years of teaching or research experience may also qualify, subject to VTU approval. Contact admissions@sjec.ac.in or the relevant Head of Department.",
    tags: "phd research doctorate research scholar msc by research eligibility aptitude test guide पीएचडी अनुसंधान ಪಿಎಚ್‌ಡಿ ಸಂಶೋಧನೆ",
    source: S("research-program"),
  },
  {
    id: "exam-section",
    title: "Examination section (Controller of Examinations)",
    text: "After SJEC became autonomous, the examination section became the Office of the Controller of Examinations and has run all examination work since 2021-22, in three phases: pre-examination, examination and post-examination. Notifications are posted on a separate updates page, and the autonomous examination rules and student and invigilator instructions are available as PDFs. Forms on the site include grade cards (consolidated and duplicate), provisional and duplicate degree certificates, grade card name correction, revaluation, make-up examination, photocopy of answer booklets, official transcript and course completion certificate. Contact the main line +91 824 2868100.",
    tags: "exam examination controller coe revaluation grade card transcript certificate make-up photocopy answer script results परीक्षा पुनर्मूल्यांकन ಪರೀಕ್ಷೆ ಮರುಮೌಲ್ಯಮಾಪನ",
    source: S("examination-section"),
  },
  {
    id: "training",
    title: "Training and the Campus to Corporate programme",
    text: "Training runs through the Training and Placement Cell's Campus to Corporate (CTC) programme, which builds knowledge, skill and attitude. It includes aptitude training, company-specific training, career counselling, technical workshops, resume writing and interview preparation, and hackathons such as HackToFuture. Resource partners listed include J V Global, Insight Job Guru, Mangalore Infotech and MuleSoft. The site lists no separate cell phone; use +91 824 2868100 or sjec@sjec.ac.in.",
    tags: "training ctc campus to corporate aptitude soft skills interview resume coding preparation placement training tpc प्रशिक्षण ತರಬೇತಿ",
    source: S("training"),
  },
  {
    id: "innovation",
    title: "Innovation and start-up bodies (IIC, EDC)",
    text: "The Institution's Innovation Council (IIC), part of the Ministry of Education's Innovation Cell, has a four-star rating; its president is Dr Shreeranga Bhat and its convener is Dr Vijetha U. It runs workshops, ideation challenges, hackathons, bootcamps, IPR sessions and mentoring. The Entrepreneurship Development Cell supports budding entrepreneurs, links the college to regional industry, and has run industry visits, talks and start-up bootcamps, with an MoU with KCCI.",
    tags: "iic innovation council edc entrepreneurship start-up startup incubation hackathon ideation innovation cell ಉದ್ಯಮ ನವೀನತೆ",
    source: S("iic"),
  },
  {
    id: "safety",
    title: "Anti-ragging, Jagruthi and complaint committees",
    text: "The Anti-Ragging Review Committee is chaired by the Principal, Dr Rio D'Souza. The 24-hour toll-free anti-ragging helplines are 1800-180-5522 and 15522, and the email is helpline@antiragging.net; the site says complaints are kept confidential. Penalties listed include dismissal from the college and hostel, an FIR, a fine of Rs 25,000, cancelled scholarships and a bar from university examinations. The Jagruthi Prevention of Sexual Assault Committee works for women students' safety and awareness; its coordinators are Ms Shivani S (shivanis@sjec.ac.in) and Ms Jane Maria Wilma Lasrado (janemaria@sjec.ac.in). The College Internal Complaint Committee is chaired by Dr Shakila B. (shakilab@sjec.ac.in). There is also a grievances and suggestions form linked from the website.",
    tags: "anti ragging ragging jagruthi harassment complaint safety women committee grievance helpline report abuse रैगिंग शिकायत ಕಿರುಕುಳ ದೂರು ರ‍್ಯಾಗಿಂಗ್",
    source: S("anti-ragging"),
  },
  {
    id: "green",
    title: "Green campus initiatives",
    text: "The website shows rooftop solar panels and solar street lights, a biogas plant, a waste segregation unit and vermicomposting, and lists rainwater harvesting, recycling and composting among its aims. It does not publish capacities or figures.",
    tags: "green solar biogas compost waste environment sustainability rainwater eco ಹಸಿರು ಸೌರ पर्यावरण सौर",
    source: S("green-initiatives"),
  },
  {
    id: "sisc",
    title: "SISC (IUCEE student chapter)",
    text: "SISC is the SJEC IUCEE Students' Chapter, with more than 55 members from different branches. It runs workshops, projects and networking with professionals, and has taken part in the IUCEE Annual Student Forum, where it won a Best Student Chapter award in 2026. Coordinators are Mr Ajeeth B (ajeethb@sjec.ac.in) and Ms Aishwarya R Acharya (aishwaryar@sjec.ac.in).",
    tags: "sisc iucee student chapter club forum chapter",
    source: S("sisc"),
  },
  {
    id: "student-bodies",
    title: "Student associations and clubs",
    text: "Department associations at SJEC include Torque, Prodigi, EELS, TechnoCrats, Genesis, Nirman, SIGMATHS, EPSILON, ChemAtom and Cipher. Student clubs include SAE India SJEC Collegiate Club, ARC-SJEC, Team SJEC Racing, Civil NexCon Club, Synergy, Dynamic SJEC Club, Samarthya and SJEC ECOVEX. Professional bodies are IEEE, ISTE, CSI and IIC, and other groups include AICUF, NSS, NCC, the SJEC LabVIEW Academy, NPTEL and Infosys Springboard. TIARA is the annual techno-cultural fest.",
    tags: "clubs associations student clubs societies ieee iste csi aicuf tiara fest racing sae aero ecovex torque prodigi eels genesis nirman cipher क्लब संघ ಕ್ಲಬ್ ಸಂಘ ತಿಯಾರ",
    source: S(''),
  },
  {
    id: 'app',
    title: 'About this app',
    text: 'SJEC Campus Navigator shows a 3D campus map with indoor and outdoor directions, a Faculty and Staff finder, a Campus Hub of events and the TIARA archive, the Canteen and Lassi Corner menus, and this Companion. Locations of rooms come from the college building plans and are marked unverified where they have not been checked on site.',
    tags: 'app navigator help how to use features what can you do ऐप ಆಪ್',
    source: { label: 'SJEC Campus Navigator' },
  },
];

/**
 * Things people ask that the official site does not answer. The Companion uses these to say "not published"
 * and point to where to ask, instead of guessing.
 */
export const gaps = [
  { id: 'gap-fees', tags: 'fee amount tuition how much fees cost per year', note: 'Fee amounts are only in PDF files; the website text has none.', ask: 'accounts@sjec.ac.in or +91 824 2868171', source: S('college-hostel-fees') },
  { id: 'gap-cabins', tags: 'cabin room number floor where does sit staff faculty', note: 'SJEC does not publish cabin, floor or block for staff. The app shows the department or office area from the building plans, marked unverified.', ask: 'the department office', source: { label: 'SJEC staff pages' } },
  { id: 'gap-timings', tags: 'canteen timings hostel timings gate timings', note: 'Canteen and hostel timings are not published on the website.', ask: 'the college office on +91 824 2868100', source: S('canteen') },
];
