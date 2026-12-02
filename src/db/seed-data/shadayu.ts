/**
 * SHADAYU: The Unconquerable Spirit. Shadrack's personal philosophy (the PDF) and
 * "The Constitution of SHADAYU" (his doc), with the symbolism of the emblem.
 */

export const MOTTO = ["Unbowed by fire.", "Unbroken by battle.", "Unconquered in spirit."] as const;
export const PURPOSE = "Grounded in faith, courageous in action, disciplined in conduct, ambitious in learning, and useful to humanity.";
export const CREED = "To live with the conviction of an unbreakable spirit, the courage of a fearless guardian, the discipline of a master, the wisdom of a lifelong student, and the compassion of a guardian of humanity.";
export const CENTRAL = "SHADAYU is a personal philosophy built around an unconquerable spirit: not a claim that life will never defeat, wound or humble you, but a commitment to respond to difficulty with conviction, courage, wisdom and purpose.";
export const NAME_NOTE = "The name is a symbolic blend inspired by Shadrach (conviction under fire) and Jatayu (courage in defence of the right). It is a created name and philosophy, not a literal translation or an established historical term.";
export const PREAMBLE = [
  "I, Shadrack, knowing that life will test me by fire, by battle and by the slow erosion of ordinary days, and choosing not to be defined by circumstance, do ordain and establish this Constitution. I do so to ground my life in faith, to arm it with courage, to order it by discipline, to enlarge it through learning, and to spend it in usefulness to humanity, so that what remains after me is greater than what was given to me.",
  "This is not a claim that I cannot be wounded, humbled or defeated. It is a commitment to how I will respond when I am.",
];
export const SUPREMACY = "This Constitution is the supreme law of my conduct. Any habit, plan, goal, relationship or ambition that conflicts with it is void to the extent of that conflict.";
export const ORDER_OF_AUTHORITY = ["God and a clear conscience", "This Constitution", "The Ten Laws", "The plan for my current Chapter", "Annual and quarterly goals", "The Daily Rite"];

export type Seat = { key: string; name: string; virtue: string; domain: string; question: string; story: string; lesson: string };
export const COUNCIL: Seat[] = [
  { key: "shadrach", name: "Shadrach", virtue: "Conviction", domain: "Integrity", question: "Am I trading a principle for comfort?", story: "In the biblical account, Shadrach refuses to abandon his faith under threat.", lesson: "Protect your integrity, remain grounded under pressure and refuse to trade core principles for temporary comfort." },
  { key: "jatayu", name: "Jatayu", virtue: "Courage", domain: "Action", question: "What must I confront that I am avoiding?", story: "In the Ramayana, Jatayu confronts Ravana while Sita is being abducted.", lesson: "Stand up for what is right, protect the vulnerable and act courageously, while recognising that courage must be guided by judgment." },
  { key: "daniel", name: "Daniel", virtue: "Wisdom & integrity", domain: "The mind", question: "Do I understand this well enough to act?", story: "Daniel represents learning, sound judgment and integrity in positions of responsibility.", lesson: "Build a capable mind, think critically, keep learning and let competence accompany ambition." },
  { key: "hanuman", name: "Hanuman", virtue: "Humility & service", domain: "The heart", question: "Whom does my strength serve: them or my ego?", story: "Hanuman represents strength joined with devotion, loyalty and humility.", lesson: "Be capable without arrogance; let your abilities serve people and purposes beyond your ego." },
  { key: "garuda", name: "Garuda", virtue: "Vision & freedom", domain: "The future", question: "Will this matter in ten years? Does it make me freer?", story: "Garuda symbolises liberation, power and perspective.", lesson: "Think beyond immediate circumstances, pursue intellectual and financial independence, and imagine what could be built for the future." },
  { key: "bhishma", name: "Bhishma", virtue: "Discipline & endurance", domain: "The body and the word", question: "Am I keeping my word: wisely, not blindly?", story: "Bhishma represents commitment and endurance.", lesson: "Practise consistency, patience and restraint. Let wisdom guide your commitments; do not confuse discipline with blind loyalty." },
  { key: "prometheus", name: "Prometheus", virtue: "Knowledge for humanity", domain: "Creation", question: "What am I building that helps someone?", story: "Prometheus represents the pursuit of knowledge for human benefit.", lesson: "Use science, technology and innovation to solve meaningful problems and expand opportunity." },
];
export const BALANCE_CLAUSE = "No seat rules alone. Courage without Daniel becomes recklessness; discipline without Garuda becomes blind loyalty; conviction without Hanuman becomes pride.";

export type Pillar = { key: string; name: string; standard: string; floor: string; steward: string };
export const PILLARS: Pillar[] = [
  { key: "spirit", name: "Spirituality", standard: "Faith, gratitude, reflection and relationship with God; humble and teachable.", floor: "Daily prayer or reflection", steward: "Shadrach" },
  { key: "mind", name: "Intellectual growth", standard: "Knowledge, critical thinking, curiosity, lifelong learning.", floor: "One focused study block daily", steward: "Daniel" },
  { key: "body", name: "Physical wellbeing", standard: "Health, strength, fitness, rest, longevity.", floor: "Move daily; protect sleep", steward: "Bhishma" },
  { key: "money", name: "Financial stewardship", standard: "Independence and wealth pursued responsibly; money a tool, never the master.", floor: "Know where every shilling went this month; save before spending", steward: "Garuda" },
  { key: "work", name: "Professional excellence", standard: "Competent, dependable, useful; value before status.", floor: "Deliver what I promised, when I promised", steward: "Prometheus" },
  { key: "people", name: "Relationships", standard: "Loyalty, respect, compassion, honesty, discernment.", floor: "No lies; show up for those who rely on me", steward: "Hanuman" },
  { key: "service", name: "Human contribution", standard: "Knowledge, resources and influence used to expand opportunity.", floor: "One deliberate act of service daily", steward: "Jatayu" },
];

export const LAWS = [
  "I will not knowingly compromise my integrity.",
  "I will never stop learning, questioning and improving.",
  "I will not allow temporary setbacks to define my future.",
  "I will pursue excellence rather than settle for avoidable mediocrity.",
  "I will respect people irrespective of their economic or social standing.",
  "I will protect my physical, intellectual and spiritual wellbeing.",
  "I will pursue financial independence without making money my master.",
  "I will choose my battles wisely and never confuse aggression with courage.",
  "I will use my knowledge, resources and influence to improve the lives of others.",
  "I will build a legacy that creates value beyond my lifetime.",
];

export const RIGHTS = [
  { name: "The right to rest", text: "without guilt, for rest is maintenance, not surrender." },
  { name: "The right to fail and begin again", text: "for resilience is recovery with greater wisdom." },
  { name: "The right to refuse", text: "anything that would require breaking the Ten Laws." },
  { name: "The right to change my mind", text: "when better evidence or wisdom arrives." },
  { name: "The right to grieve", text: "for strength is not invincibility." },
  { name: "The right to remain a student", text: "at every age and title." },
  { name: "The right to joy", text: "for a life of purpose need not be a life without delight." },
];

export const RED_LINES = [
  "Gaining money, position or advantage through deceit, bribery or fraud.",
  "Humiliating or exploiting anyone because they have less power, money or status than I do.",
  "Sacrificing my health or faith as the price of ambition.",
  "Betraying a trust placed in me.",
  "Mistaking anger or aggression for courage.",
];

export type Chapter = { key: string; n: string; name: string; mandate: string; body: string; aim: string; sign: string };
export const CHAPTERS: Chapter[] = [
  { key: "foundation", n: "I", name: "The Foundation", mandate: "Master yourself", body: "Build spiritual grounding, healthy routines, emotional discipline, intellectual curiosity and self-awareness.", aim: "Become someone I can depend on.", sign: "My routines hold without supervision or mood." },
  { key: "ascension", n: "II", name: "The Ascension", mandate: "Master your craft", body: "Develop rare and valuable skills, professional excellence, financial literacy and a reputation for reliability.", aim: "Become valuable before seeking influence.", sign: "Others seek out my competence by name." },
  { key: "expansion", n: "III", name: "The Expansion", mandate: "Build and create", body: "Create projects, businesses, institutions and opportunities; develop leadership and invest in people.", aim: "Move from personal achievement to value at scale.", sign: "Something I built creates value without my daily presence." },
  { key: "contribution", n: "IV", name: "The Contribution", mandate: "Serve humanity", body: "Mentor others, support education and innovation, and use influence responsibly.", aim: "Make success meaningful to others.", sign: "Someone I lifted is now lifting others." },
  { key: "legacy", n: "V", name: "The Legacy", mandate: "Transcend yourself", body: "Build enduring institutions, transfer knowledge, develop future leaders and preserve values through action.", aim: "Leave work that keeps benefiting people.", sign: "Institutions, knowledge and people carry the values on without me." },
];

export type Rite = { key: string; practice: string; intention: string; seat: string };
export const RITE: Rite[] = [
  { key: "pray", practice: "Prayer, reflection and gratitude", intention: "Ground myself in faith and humility", seat: "Shadrach" },
  { key: "body", practice: "Exercise and care for the body", intention: "Build strength and consistency", seat: "Bhishma" },
  { key: "study", practice: "Deep study and focused learning", intention: "Develop knowledge and sound judgment", seat: "Daniel" },
  { key: "act", practice: "Courageous, responsible action", intention: "Address what needs to be addressed", seat: "Jatayu" },
  { key: "serve", practice: "An act of service", intention: "Use my strength to help someone", seat: "Hanuman" },
  { key: "plan", practice: "Long-term planning", intention: "Look beyond immediate pressures", seat: "Garuda" },
  { key: "create", practice: "Create, solve or improve something", intention: "Turn knowledge into useful progress", seat: "Prometheus" },
];
export const NIGHTLY_QUESTION = "Did my actions today reflect the person I am trying to become?";
export const RITE_NOTE = "Consistency matters more than perfection. This Rite is a guide, not a test of my worth.";

export const COURTS = [
  { name: "The Nightly Tribunal", when: "5 minutes, every night", text: "One question: did my actions today reflect the person I am trying to become? Note one win, one lesson, one correction for tomorrow." },
  { name: "The Weekly Council", when: "Sunday, 30 minutes", text: "Score each of the Seven Pillars from 1 to 5. Any pillar below its floor receives one concrete action for the coming week." },
  { name: "The Quarterly Assembly", when: "Every quarter", text: "Review goals against the mandate of my current Chapter. Drop what no longer serves it." },
  { name: "The Annual Convention", when: "Every birthday", text: "Read this Constitution in full, consider amendments, declare my current Chapter, and renew the Oath." },
];

export const EMERGENCY = [
  { key: "pause", name: "Pause.", text: "Respond; do not react. (Marcus Aurelius)" },
  { key: "divide", name: "Divide the ground.", text: "Write what is within my control and what is not. Act only on the first." },
  { key: "floors", name: "Hold the floors.", text: "Sleep, food, prayer, and one small completed task. Nothing more is required today." },
  { key: "consult", name: "Consult Shadrach and Jatayu.", text: "What principle must I keep? What right action is mine to take?" },
  { key: "counsel", name: "Seek counsel.", text: "No spirit is unconquered alone; speak to someone I trust." },
  { key: "meaning", name: "Find the meaning.", text: "Ask what this hardship asks of me, not only what it takes from me. (Viktor Frankl)" },
];
export const SUSPENSION = "During an emergency, ambitions, targets and timelines may be suspended. Laws 1, 5 and 6 may never be suspended.";
export const FLOORS = ["Sleep", "Food", "Prayer", "One small completed task"];

export const COUNSEL = [
  { school: "Stoicism", teacher: "Marcus Aurelius", text: "Focus on what is within your control; respond thoughtfully rather than react impulsively." },
  { school: "Virtue ethics", teacher: "Aristotle", text: "Build character through habits. Excellence is practised repeatedly, not declared once." },
  { school: "Meaning", teacher: "Viktor Frankl", text: "Find meaning through responsibility, purpose and the way you respond to hardship." },
  { school: "Servant leadership", teacher: "Nelson Mandela", text: "Use influence to build, reconcile, uplift and serve." },
  { school: "Renaissance curiosity", teacher: "Leonardo da Vinci", text: "Remain curious across disciplines and connect ideas creatively." },
];

export const EMBLEM = [
  { name: "Seven-pointed star", text: "The Council of Seven and the Seven Pillars: Shadrach, Jatayu, Daniel, Hanuman, Garuda, Bhishma, Prometheus." },
  { name: "Wings raised, seven feathers each", text: "Jatayu's courage and Garuda's vision and freedom, and the Seven Pillars that carry the life upward." },
  { name: "The torch", text: "Prometheus: knowledge carried for the benefit of others. It is the bird's body." },
  { name: "Three flames", text: "The furnace that could not consume Shadrach. Trials survived, not avoided." },
  { name: "The shield", text: "Integrity guarded under pressure. Law 1, entrenched and never amended." },
  { name: "Obsidian, gold, ember", text: "Endurance, faith and excellence, and courage tested by fire." },
];

export const OATH = [
  "I shall walk through life with faith as my foundation, courage as my companion, wisdom as my guide and discipline as my instrument.",
  "I shall not bow to pressure, surrender to adversity, or allow temporary circumstances to dictate the limits of my potential.",
  "I shall pursue knowledge relentlessly, cultivate excellence, build enduring wealth and use my abilities to advance the human condition.",
  "I shall be ambitious without arrogance, powerful without oppression, successful without losing humility, and courageous without abandoning wisdom.",
  "I shall measure my life not merely by what I accumulate, but by what I create, whom I uplift and what remains because I lived.",
];

export const REMINDERS = [
  { name: "Strength is not invincibility.", text: "You will fail, grieve, learn and begin again. Resilience is the ability to recover with greater wisdom." },
  { name: "Greatness is not recognition.", text: "Build substance before seeking applause. Let your work and conduct speak." },
  { name: "Ambition is not purpose.", text: "Wealth, titles and influence are instruments. Use them in service of a life that means something." },
];

export const AMENDMENT_RULES = [
  "This is a living Constitution. It may be amended only at the Annual Convention, or after a 30-day cooling-off period from when the amendment was first written.",
  "An amendment passes only if it makes me more honest, courageous, wise, disciplined or compassionate.",
  "Entrenched provisions: Law 1 (integrity), Article VI (Rights of the Spirit) and the Suspension Clause of Article XI cannot be repealed.",
  "Every amendment shall be recorded with its date and reason.",
];
export const LIVING_NOTE = "This is a starting constitution, not a rigid rulebook. Review it as you gain experience. Keep what helps you become more honest, courageous, wise, disciplined and compassionate; revise what no longer serves those ends.";
export const TRADITIONS_NOTE = "The figures named here come from distinct religious and cultural traditions. Their use is symbolic and comparative, not a claim that those traditions share one mythology.";

/** The Council seat that presides over a given day (rotates through all seven). */
export function seatForDay(iso: string) {
  const n = Math.floor(Date.parse(iso + "T00:00:00Z") / 864e5);
  return COUNCIL[((n % 7) + 7) % 7];
}
