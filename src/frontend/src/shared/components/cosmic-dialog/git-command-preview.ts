// Display only: these strings are never sent to a shell or used to execute Git.
export function redactCommand(value: string): string {
  return value.replace(/((?:https?|ssh|git):\/\/)[^\s/@]+(?::[^\s/@]*)?@/gi, '$1[redacted]@').replace(/\b(Authorization\s*[:=]\s*(?:Bearer|Basic)\s+)\S+/gi, '$1[redacted]').replace(/\b((?:password|passwd|token|secret|access_token)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s&]+)/gi, '$1[redacted]');
}
export function gitCommand(args: readonly string[]): string { return 'git ' + args.map(arg => /^[a-zA-Z0-9_./:@=+*-]+$/.test(arg) ? arg : "'" + arg.replace(/'/g, "''") + "'").join(' '); }
