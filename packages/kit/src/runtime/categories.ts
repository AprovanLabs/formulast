// The fixed set of categories. Each is a folder under `formulas/`.

export interface Category {
  id: string;
  title: string;
  summary: string;
}

const c = (id: string, title: string, summary: string): Category => ({ id, title, summary });

export const CATEGORIES: Category[] = [
  c(
    'everyday',
    'Everyday math',
    'Percent change, tip split, unit price, discount stacking, GPA, time card.',
  ),
  c(
    'units',
    'Unit conversion',
    'Length, mass, temperature, data size, fuel economy, pressure, torque, typographic units.',
  ),
  c(
    'datetime',
    'Dates and time',
    'Date difference, business days, ISO week, time zones, duration math, cron schedules.',
  ),
  c(
    'finance',
    'Personal finance',
    'Compound interest, loan payment, amortization, debt payoff, savings goal, inflation, FIRE number, credit card payoff.',
  ),
  c(
    'investing',
    'Investing',
    'CAGR, NPV, IRR, Sharpe ratio, Black-Scholes, bond yield, DCA, position sizing, Kelly criterion.',
  ),
  c(
    'housing',
    'Housing and real estate',
    'Mortgage, affordability, rent vs buy, cap rate, refinance break-even, cash-on-cash.',
  ),
  c(
    'business',
    'Business and accounting',
    'Current ratio, quick ratio, ROE, unit margin, balance sheet, break-even, SaaS churn, LTV:CAC, runway, depreciation.',
  ),
  c('tax', 'Tax and payroll', 'Tax brackets, sales tax, VAT, hourly to salary, overtime.'),
  c(
    'math',
    'Algebra and arithmetic',
    'Fractions, GCD/LCM, quadratic roots, logarithms, primes, matrices, systems of equations, combinatorics.',
  ),
  c(
    'geometry',
    'Geometry and trigonometry',
    'Areas, volumes, triangle solver, polygon area, circle segments, vectors, coordinate transforms.',
  ),
  c(
    'stats',
    'Statistics and probability',
    'Descriptive stats, t-test, chi-square, confidence interval, sample size, A/B test, Bayes, regression, distributions.',
  ),
  c(
    'physics',
    'Physics',
    'Kinematics, projectile motion, energy, momentum, pendulum, ideal gas, lenses, Doppler, orbits.',
  ),
  c('chemistry', 'Chemistry', 'Molar mass, dilution, pH, stoichiometry, solution prep, half-life.'),
  c(
    'electronics',
    'Electronics and electrical',
    "Ohm's law, resistor codes, voltage divider, LED resistor, RC filter, 555 timer, battery life, wire gauge.",
  ),
  c(
    'engineering',
    'Mechanical and civil engineering',
    'Beam deflection, gear ratio, torque, Reynolds number, pipe flow, heat transfer, stress and strain.',
  ),
  c(
    'construction',
    'Home and construction',
    'Paint, concrete, flooring, tile, drywall, stairs, roofing pitch, mulch, BTU sizing.',
  ),
  c(
    'computing',
    'Computing and networking',
    'Base conversion, subnetting, bandwidth, RAID, storage, uptime/SLA, transfer time, checksums, color conversion.',
  ),
  c(
    'ai',
    'AI and machine learning',
    'UCB1, softmax, confusion matrix, F1, LLM token cost, GPU memory, learning rate schedules.',
  ),
  c(
    'health',
    'Health and fitness',
    'BMI, BMR and TDEE, heart rate zones, one-rep max, running pace, sleep cycles.',
  ),
  c(
    'cooking',
    'Cooking and food',
    "Recipe scaling, baker's percentage, pan conversion, coffee ratio, brine, roasting time, ABV.",
  ),
  c(
    'garden',
    'Garden, outdoors, and pets',
    'Seed spacing, soil volume, fertilizer, pet age, aquarium volume, hiking time.',
  ),
  c(
    'travel',
    'Travel and automotive',
    'Trip cost, EV charging, fuel economy, tire size, stopping distance, great-circle distance, time zone arrival.',
  ),
  c(
    'earth',
    'Earth, weather, and astronomy',
    'Wind chill, heat index, dew point, sunrise, moon phase, telescope magnification, solar output.',
  ),
  c(
    'media',
    'Photo, audio, video, and design',
    'Depth of field, exposure, crop factor, aspect ratio, BPM delay, audio file size, contrast ratio, type scale.',
  ),
  c(
    'games',
    'Games, sports, and hobbies',
    'Dice odds, poker outs, league standings, yarn yardage, 3D print cost.',
  ),
  c(
    'text',
    'Text and encoding',
    'Word count, reading time, case conversion, Base64, Roman numerals, check digits.',
  ),
  c(
    'logistics',
    'Freight and logistics',
    'Freight class, dimensional weight, pallet configuration, container loading, landed cost, cost per mile.',
  ),
  c(
    'retail',
    'Retail and e-commerce',
    'Marketplace fees, sell-through rate, open-to-buy, free shipping threshold, markdowns.',
  ),
  c(
    'manufacturing',
    'Manufacturing and quality',
    'Process capability, control charts, takt time, sigma level, yield, acceptance sampling, MTBF.',
  ),
  c(
    'projects',
    'Project management',
    'Earned value, critical path, PERT, decision matrix, prioritization, sprint capacity.',
  ),
  c(
    'workforce',
    'Workforce and safety',
    'Staffing, full-time equivalent, PTO accrual, employer cost, cost per hire, absence rate.',
  ),
  c(
    'hospitality',
    'Hospitality and events',
    'Hotel performance, catering quantities, prime cost, pour cost, menu engineering.',
  ),
  c(
    'farming',
    'Farming and livestock',
    'Gestation, livestock weight, grain bins, crop yield, seeding rate, sprayer calibration.',
  ),
  c(
    'forestry',
    'Forestry and trees',
    'Log scale, basal area, tree height, timber value, firewood cords.',
  ),
  c(
    'biology',
    'Ecology and genetics',
    'Punnett squares, Hardy-Weinberg, species diversity, mark-recapture, population growth.',
  ),
  c(
    'sewing',
    'Sewing, quilting, and fiber',
    'Fabric yardage, quilt backing and binding, circle skirts, cross stitch, knitting increases.',
  ),
  c(
    'woodworking',
    'Woodworking',
    'Cut lists, wood movement, epoxy volume, segmented rings, compound miters, shelf sag.',
  ),
  c(
    'crafts',
    'Studio crafts and making',
    'Candle wax, soap recipes, clay shrinkage, glaze batches, gemstones, ring sizes.',
  ),
  c(
    'publishing',
    'Print and publishing',
    'Book spine, words to pages, royalties, paper weight, imposition, booklet pagination.',
  ),
  c(
    'aviation',
    'Aviation and spaceflight',
    'Crosswind, wind triangle, weight and balance, true airspeed, descent, fuel planning.',
  ),
  c(
    'marine',
    'Boating, sailing, and diving',
    'Hull speed, propeller slip, anchor scope, course to steer, tides, distance to horizon.',
  ),
  c(
    'radio',
    'Radio and RF',
    'Link budget, SWR, RF power, Fresnel zone, coax loss, Maidenhead locators.',
  ),
  c(
    'music',
    'Music',
    'Chords, transposition, scales, key signatures, progressions, capo, intervals.',
  ),
  c(
    'acoustics',
    'Acoustics and sound systems',
    'Speaker enclosures, reverberation, room modes, amplifier power, delay alignment.',
  ),
  c(
    'fabrication',
    'Machining and metal fabrication',
    'Metal weight, bend allowance, bolt circles, tap drills, press brake tonnage.',
  ),
  c(
    'economics',
    'Economics',
    'Elasticity, market equilibrium, tax incidence, cost curves, comparative advantage.',
  ),
  c(
    'insurance',
    'Insurance and risk',
    'Life insurance needs, loss ratio, actual cash value, deductibles, premium proration.',
  ),
  c(
    'society',
    'Elections and demography',
    'Ranked choice, apportionment, voting power, election swing, population measures.',
  ),
  c(
    'data',
    'Data and tables',
    'CSV and JSON tools: summaries, joins, diffs, queries, validation, and conversion.',
  ),
  c(
    'planning',
    'Scheduling and planning',
    'Free time, rotas, agendas, dependencies, task assignment, bin packing.',
  ),
];

export const categoryOf = (id: string) => CATEGORIES.find((x) => x.id === id);

/** A broad subject that gathers related categories for browsing. */
export interface Subject {
  id: string;
  title: string;
  summary: string;
  categories: string[];
}

const s = (id: string, title: string, summary: string, categories: string): Subject => ({
  id,
  title,
  summary,
  categories: categories.split(' '),
});

export const SUBJECTS: Subject[] = [
  s(
    'daily',
    'Everyday',
    'Tips, grades, dates, conversions, and trips.',
    'everyday units datetime planning travel',
  ),
  s(
    'money',
    'Money and work',
    'Loans, savings, pay, homes, and business.',
    'finance housing tax investing insurance economics business retail logistics manufacturing projects workforce hospitality',
  ),
  s(
    'living',
    'Home and life',
    'Fitness, cooking, projects, gardens, and games.',
    'health cooking construction woodworking garden farming sewing crafts games',
  ),
  s('numbers', 'Math', 'Algebra, shapes, statistics, and odds.', 'math geometry stats society'),
  s(
    'science',
    'Science and engineering',
    'Motion, matter, weather, circuits, and machines.',
    'physics chemistry earth biology forestry electronics radio engineering fabrication aviation marine',
  ),
  s(
    'digital',
    'Tech and media',
    'Networks, AI, text, photos, and sound.',
    'computing data ai text media music acoustics publishing',
  ),
];

const OTHER = s('other', 'More', 'Everything else.', '');

export const subjectOf = (category: string) =>
  SUBJECTS.find((x) => x.categories.includes(category)) ?? OTHER;
