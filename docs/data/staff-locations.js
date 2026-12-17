/*
 * Where to find staff on campus.
 *
 * sjec.ac.in does NOT publish cabin, floor or block for any staff member (checked on the faculty profile
 * pages), so nothing here comes from a staff list. It is joined from two things this project already has:
 *   - the map's building plans (data/block3.js and the other block files): rooms named "HOD", "Staff Room",
 *     "Principal's Room" and so on. Those plans are illustrative and many rooms carry `verify: true`;
 *   - the department grouping the college itself shows on its staff pages.
 * Every spot says which of those it rests on (`basis`), and the app shows that to the user.
 *
 * To add a REAL cabin for one person, add a line to personSpots (exact name as in data/staff-directory.json):
 *   'Dr Harivinod N': [{ place: '6-NW', note: 'Cabin 6.03' }],
 * `place` must be an id from the campus map (see window.BlockNav.places). Unknown ids are ignored at runtime,
 * so nothing here can send someone to a place that is not on the map.
 */

const PLAN = 'Building plan (unverified)';

const spot = (place, label, basis = PLAN, note = '') => ({ place, label, basis, note });

// Department name exactly as it appears in data/staff-directory.json -> where its people usually sit.
// `head` is used for the HOD, `dean` for a Dean (only where the plan names a Dean's room), `staff` for everyone else.
export const departmentSpots = {
  'Mathematics': {
    head: [spot('1-NW', 'Mathematics HOD room')],
    staff: [spot('1-NE', 'Mathematics staff room'), spot('2-E2', 'Mathematics faculty cabin')],
  },
  'Physics': {
    head: [spot('2-NW', 'Physics HOD & staff room')],
    staff: [spot('2-NE', 'Physics faculty cabin'), spot('2-NW', 'Physics HOD & staff room')],
  },
  'Chemistry': {
    head: [spot('G-C4', 'Chemistry HOD & staff room', 'Fire-escape plan, ground floor')],
    staff: [spot('G-C4', 'Chemistry HOD & staff room', 'Fire-escape plan, ground floor')],
  },
  'Mechanical': {
    head: [spot('3-NW', 'Mechanical HOD room')],
    staff: [spot('MECHCOMPLEX-ENT', 'Mechanical Dept & Faculty Complex', 'Campus map'), spot('3-NE', 'Mechanical staff room')],
  },
  'Civil': {
    head: [spot('AB4-ENT', 'AB-IV, Department of Civil Engineering', 'Campus map')],
    staff: [spot('AB4-ENT', 'AB-IV, Department of Civil Engineering', 'Campus map'), spot('CIVILSOUTH-ENT', 'Civil labs', 'Campus map')],
  },
  // The college site lists these three under "Intelligent Computing and Business Systems" (ICBS);
  // the 6th floor of AB-III is marked as the ICBS HOD office on the plan.
  'Artificial Intelligence & Machine Learning': { head: [spot('6-NW', 'ICBS HOD office')], staff: [spot('6-NE', 'ICBS faculty cabin')] },
  'Computer Science & Engineering (Data Science)': { head: [spot('6-NW', 'ICBS HOD office')], staff: [spot('6-NE', 'ICBS faculty cabin')] },
  'Computer Science & Business Systems': { head: [spot('6-NW', 'ICBS HOD office')], staff: [spot('6-NE', 'ICBS faculty cabin')] },
  'Master of Business Administration': {
    head: [spot('7-DEAN', 'MBA Dean room')],
    dean: [spot('7-DEAN', 'MBA Dean room')],
    staff: [spot('7-C2', 'Faculty cabin 01'), spot('7-C3', 'Faculty cabin 02')],
  },
  'MBA - Innovation, Entrepreneurship & Venture Development': {
    head: [spot('7-DEAN', 'MBA Dean room')],
    dean: [spot('7-DEAN', 'MBA Dean room')],
    staff: [spot('7-C2', 'Faculty cabin 01'), spot('7-C3', 'Faculty cabin 02')],
  },
};

// Non-teaching staff: the first rule whose pattern matches the designation wins.
export const officeSpots = [
  { match: /principal'?s office/i, spots: [spot('ADMIN-1-10', "Principal's room (Upper ground floor, Administrative Block)")] },
  { match: /director'?s office/i, spots: [spot('ADMIN-1-07', "Director's room (Upper ground floor, Administrative Block)")] },
  { match: /(account|admission|administration|administrative|\bhr\b|human resource|examination|\bcoe\b|placement|secretary|registrar|\boffice\b|clerk)/i, spots: [spot('ADMIN-ENT', 'Administrative Block', 'Campus map', 'The room inside the block is not published. Ask at reception.')] },
];

// Leaders whose designation names the office they sit in.
export const roleSpots = [
  { match: /^principal\b/i, spots: [spot('ADMIN-1-10', "Principal's room (Upper ground floor, Administrative Block)")] },
];

export const personSpots = {};
