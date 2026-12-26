/**
 * Demo mode shows shortcuts that exist only while the app runs on browser data:
 * the portal switch, "Viewing as", backup/restore, demo sign-in hints and the
 * simulated payment failure. Set NEXT_PUBLIC_DEMO_MODE=false to hide them all.
 */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE !== "false";

/**
 * Sign-in goes through the API (NextAuth + MongoDB) instead of the browser demo. Off by default; switch on in
 * Development and Preview only. Production stays on the browser demo until launch (M10). The rest of the app
 * still reads browser data until its own milestone moves it to the API.
 */
export const API_AUTH = process.env.NEXT_PUBLIC_API_AUTH === "true";

/**
 * Courses, the website and uploads go through the API (M2). Needs API sign-in too, because editing them needs
 * a server session. Same rule as API_AUTH: Development and Preview only until launch.
 */
export const API_CATALOGUE = API_AUTH && process.env.NEXT_PUBLIC_API_CATALOGUE === "true";

/**
 * Registration, enrolment and payments go through the API (M3), with Razorpay checkout. Needs the catalogue on
 * the API too, because prices and seats are checked against the server's courses and batches.
 */
export const API_PAYMENTS = API_CATALOGUE && process.env.NEXT_PUBLIC_API_PAYMENTS === "true";
/** Lessons, progress, quizzes, practicals, doubts, profile and certificate claims (M4), on top of payments. */
export const API_LEARNING = API_PAYMENTS && process.env.NEXT_PUBLIC_API_LEARNING === "true";
/** Student screens that read through GraphQL (`me`, `myCourse`, `myFees`), on top of learning. */
export const API_GRAPHQL = API_LEARNING && process.env.NEXT_PUBLIC_API_GRAPHQL === "true";
/** Attendance, live classes, notices, practical review, assessments, certificates, guest lectures (M5), on top of learning. */
export const API_CLASSROOM = API_LEARNING && process.env.NEXT_PUBLIC_API_CLASSROOM === "true";
/** Students, batches, faculty, staff, enquiries, privacy, settings and logs (M6), on top of the classroom. */
export const API_ADMIN = API_CLASSROOM && process.env.NEXT_PUBLIC_API_ADMIN === "true";

/**
 * The release candidate (M8): every part on the API and the demo controls off. The browser then keeps only
 * public data (courses, website) between visits, never students, fees, attendance or staff records, and the
 * portals wait for the server's copy before showing a page.
 */
export const API_ONLY = API_ADMIN && !DEMO_MODE;
