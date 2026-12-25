export function shareLink(total: number, siteUrl: string): string {
  const text = `I scored ${total}/10 on InterviewReady's call centre practice interview. Try your first interview free: ${siteUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
