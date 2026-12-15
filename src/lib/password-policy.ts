// Password rules shared by the browser (live hints) and the server (enforced).
const COMMON = ["password", "password1", "123456789", "12345678", "qwerty123", "sriif123", "admin123", "welcome123", "iloveyou", "letmein123"];

export function passwordProblems(pw: string, email = ""): string[] {
  const out: string[] = [];
  if (pw.length < 10) out.push("At least 10 characters");
  if (pw.length > 128) out.push("At most 128 characters");
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) out.push("Letters and numbers");
  const local = email.split("@")[0]?.toLowerCase();
  if (local && local.length >= 3 && pw.toLowerCase().includes(local)) out.push("Must not contain your email name");
  if (COMMON.includes(pw.toLowerCase())) out.push("Too common");
  return out;
}
