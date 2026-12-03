/**
 * Launch settings shared by server code and the statically rendered marketing
 * pages. Read straight from process.env (no full env validation) so a static
 * page can use them at build time; env.ts validates the same variables.
 */
export type SignupMode = "open" | "waitlist";

export function signupMode(): SignupMode {
  return process.env.SIGNUP_MODE === "waitlist" ? "waitlist" : "open";
}

/** The main call to action on marketing pages: create an account, or join the waitlist. */
export function primaryCta(): { href: string; label: string } {
  return signupMode() === "waitlist" ? { href: "/waitlist", label: "Join the waitlist" } : { href: "/signup", label: "Build my portfolio" };
}

export const legal = {
  /** Who operates this deployment: the "we" in the privacy policy and terms. */
  operator: () => process.env.LEGAL_OPERATOR_NAME?.trim() || "Buildfolio",
  /** Where privacy requests and legal notices go. Set it before launch. */
  contactEmail: () => process.env.LEGAL_CONTACT_EMAIL?.trim() || null,
  /** Date the policy text below last changed. Update it with the text. */
  updated: "December 3, 2026",
};
