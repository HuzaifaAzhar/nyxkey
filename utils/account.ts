import type { PasswordEntry } from "@/types/password";

/**
 * The username and email of a login. Older logins and other apps only have
 * one field for both, so an email found there counts as the email.
 */
export const accountOf = ({
  username,
  email,
}: Pick<PasswordEntry, "username" | "email">): {
  username: string;
  email: string;
} =>
  !email && /^\S+@\S+\.\S+$/.test(username)
    ? { username: "", email: username }
    : { username, email: email ?? "" };
