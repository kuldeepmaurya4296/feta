/**
 * Demo mode shows shortcuts that exist only while the app runs on browser data:
 * the portal switch, "Viewing as", backup/restore, demo sign-in hints and the
 * simulated payment failure. Set NEXT_PUBLIC_DEMO_MODE=false to hide them all.
 */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE !== "false";
