// Applicant systems that ask for an account before the application. Wera
// fills a job-site password only on these hosts (#265), the way a password
// manager fills only the site a password was saved for.
const JOB_SITE_HOSTS = /(^|\.)(myworkdayjobs\.com|myworkdaysite\.com|workday\.com|icims\.com|taleo\.net|successfactors\.(com|eu)|sapsf\.(com|eu)|oraclecloud\.com|brassring\.com|dayforcehcm\.com|paycomonline\.(net|com)|ultipro\.(com|ca)|ukg\.net|recruiting2?\.adp\.com|workforcenow\.adp\.com|smartrecruiters\.com|jobvite\.com|avature\.net|phenompeople\.com|eightfold\.ai|csod\.com|rippling(-ats)?\.com|greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|bamboohr\.com|paylocity\.com|applytojob\.com)$/i;

export function isJobSiteHost(host: string): boolean {
  return JOB_SITE_HOSTS.test(host);
}
