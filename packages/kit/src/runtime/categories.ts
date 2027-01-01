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
    'sewing',
    'Sewing, quilting, and fiber',
    'Fabric yardage, quilt backing and binding, circle skirts, cross stitch, weaving, curtains.',
  ),
  c(
    'woodworking',
    'Woodworking',
    'Wood movement, epoxy resin, segmented rings, compound miters, shelf sag, dovetails, cabinet doors.',
  ),
  c(
    'crafts',
    'Studio crafts and making',
    'Candle wax, soap lye, precious metal value, clay shrinkage, ring size, 3D printing filament.',
  ),
  c(
    'publishing',
    'Print and publishing',
    'Book spine and cover, words to pages, royalties, paper weight, imposition, print job cost.',
  ),
];

export const categoryOf = (id: string) => CATEGORIES.find((x) => x.id === id);
