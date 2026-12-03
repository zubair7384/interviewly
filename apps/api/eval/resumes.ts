// Twenty fictional resumes with known facts, for checking resume summaries (milestone 8 target:
// summaries correct on 20 sample resumes). People and employers are invented. Layouts vary on purpose:
// different section names, date styles, bullet characters and orders.

export interface ResumeCase {
  id: string;
  text: string;
  truth: { name: string; companies: string[]; roles: string[]; skills: string[]; institution: string; numbers: string[] };
}

const FIRST = ['Ayesha', 'Bilal', 'Hamza', 'Fatima', 'Usman', 'Zainab', 'Omar', 'Mahnoor', 'Danish', 'Sana', 'Ali', 'Hira', 'Faisal', 'Maryam', 'Kashif', 'Noor', 'Saad', 'Iqra', 'Taha', 'Rabia'];
const LAST = ['Qureshi', 'Malik', 'Siddiqui', 'Chaudhry', 'Raza', 'Hashmi', 'Butt', 'Kazmi', 'Sheikh', 'Abbasi'];
const COMPANIES = ['Indus Ledger', 'Ravi Mobility', 'Kohsar Health', 'Margalla Systems', 'Thar Analytics', 'Chenab Retail', 'Saffron Pay', 'Hunza Cloud', 'Lahore Logistics Co', 'Karakoram Labs', 'Clifton Media', 'Sindh Grid'];
const ROLES = [['Software Engineer', 'Senior Software Engineer'], ['Frontend Developer', 'Lead Frontend Developer'], ['Data Analyst', 'Data Engineer'], ['QA Engineer', 'SDET'], ['Backend Developer', 'Staff Backend Engineer'], ['Mobile Developer', 'Senior Mobile Developer']];
const SKILLS = [['Python', 'Django', 'PostgreSQL', 'Celery'], ['React', 'TypeScript', 'Next.js', 'Tailwind'], ['SQL', 'Airflow', 'dbt', 'BigQuery'], ['Selenium', 'Playwright', 'Jest', 'Postman'], ['Go', 'Kafka', 'Redis', 'Kubernetes'], ['Kotlin', 'Swift', 'Flutter', 'Firebase']];
const SCHOOLS = ['NUST', 'FAST-NUCES', 'LUMS', 'COMSATS', 'University of the Punjab', 'IBA Karachi'];
const WINS = [['cut page load time by 42%', '42%'], ['reduced cloud costs by PKR 1.2 million a year', '1.2 million'], ['raised test coverage from 35% to 80%', '80%'], ['processed 3 million events a day', '3 million'], ['lowered crash rate to 0.3%', '0.3%'], ['shipped 14 releases in a year', '14']];

export function resumeCases(): ResumeCase[] {
  const out: ResumeCase[] = [];
  for (let i = 0; i < 20; i++) {
    const name = `${FIRST[i]} ${LAST[i % LAST.length]}`;
    const t = i % ROLES.length;
    const c1 = COMPANIES[i % COMPANIES.length], c2 = COMPANIES[(i + 5) % COMPANIES.length];
    const [junior, senior] = ROLES[t];
    const skills = SKILLS[t];
    const school = SCHOOLS[i % SCHOOLS.length];
    const [win1, n1] = WINS[i % WINS.length], [win2, n2] = WINS[(i + 3) % WINS.length];
    const y = 2016 + (i % 5);
    const bullet = ['-', '•', '*'][i % 3];
    const dates = i % 2 ? [`${y + 3} – Present`, `${y} – ${y + 3}`] : [`Jan ${y + 3} to now`, `Jun ${y} to Dec ${y + 2}`];
    const sections = {
      header: `${name}\n${senior} | ${['Lahore', 'Karachi', 'Islamabad'][i % 3]} | ${name.split(' ')[0].toLowerCase()}@example.com`,
      experience: `${i % 4 === 0 ? 'WORK HISTORY' : 'Experience'}\n${senior}, ${c1} (${dates[0]})\n${bullet} ${win1[0].toUpperCase()}${win1.slice(1)}.\n${bullet} Mentored two junior engineers.\n\n${junior} at ${c2}, ${dates[1]}\n${bullet} ${win2[0].toUpperCase()}${win2.slice(1)}.`,
      skills: `${i % 3 === 0 ? 'Technical skills' : 'Skills'}: ${skills.join(', ')}`,
      education: `Education\n${['BS', 'BSc', 'BE'][i % 3]} Computer Science, ${school}, ${y - 1}`,
    };
    const order = i % 2 ? ['header', 'skills', 'experience', 'education'] : ['header', 'experience', 'education', 'skills'];
    out.push({
      id: `R${String(i + 1).padStart(2, '0')}`,
      text: order.map((k) => sections[k as keyof typeof sections]).join('\n\n'),
      truth: { name, companies: [c1, c2], roles: [senior, junior], skills, institution: school, numbers: [n1, n2] },
    });
  }
  return out;
}
