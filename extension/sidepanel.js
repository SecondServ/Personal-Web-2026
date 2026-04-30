/** ─────────────────────────────────────────────────────────
 *  Resume Tailor — Side Panel logic
 *
 *  Two independent sections:
 *   SECTION 1 – My Profile  (always visible)
 *   SECTION 2 – Job Search  (always visible)
 * ──────────────────────────────────────────────────────────*/

const API_BASE = 'http://localhost:4000';

// ── DOM handles ────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

// Status pills
const statusLinkedIn    = $('status-linkedin');
const statusLinkedInJob = $('status-linkedin-job');
const statusOtherJob    = $('status-other-job');
const statusOtherJobTxt = $('status-other-job-text');
const statusOther       = $('status-other');
const statusOtherText   = $('status-other-text');

// Profile section cards
const cardImport       = $('card-import');
const cardLoading      = $('card-loading');
const cardError        = $('card-error');
const cardSuccess      = $('card-success');
const cardInstructions = $('card-instructions');

// Job section cards
const cardImportJob    = $('card-import-job');
const cardJobLoading   = $('card-job-loading');
const cardJobError     = $('card-job-error');
const cardJobSuccess   = $('card-job-success');
const cardJobHint      = $('card-job-hint');

// Buttons
const btnImport           = $('btn-import');
const btnRetry            = $('btn-retry');
const btnImportJob        = $('btn-import-job');
const btnRetryJob         = $('btn-retry-job');
const btnImportAnotherJob = $('btn-import-another-job');

// Text
const loadingTxt  = $('loading-text');
const errorTxt    = $('error-text');
const jobErrorTxt = $('job-error-text');

// ── Section-scoped show helpers ────────────────────────────
const PROFILE_CARDS = [cardImport, cardLoading, cardError, cardSuccess, cardInstructions];
const JOB_CARDS     = [cardImportJob, cardJobLoading, cardJobError, cardJobSuccess, cardJobHint];

function showProfileCard(...visible) {
  PROFILE_CARDS.forEach((el) => { el.hidden = !visible.includes(el); });
}

function showJobCard(...visible) {
  JOB_CARDS.forEach((el) => { el.hidden = !visible.includes(el); });
}

// ── URL detection helpers ──────────────────────────────────
function isLinkedInProfile(url = '') {
  return /linkedin\.com\/in\//i.test(url);
}

function isLinkedInJob(url = '') {
  return /linkedin\.com\/jobs\/(view|search|collections)\//i.test(url);
}

function isOtherJobPage(url = '', title = '') {
  const u = url.toLowerCase();
  const t = title.toLowerCase();
  return (
    /\/jobs?\//i.test(u) ||
    /\/careers?\//i.test(u) ||
    /\/job-detail/i.test(u) ||
    /\/posting/i.test(u) ||
    /greenhouse\.io|lever\.co|workday\.com|ashbyhq\.com|smartrecruiters\.com|jobvite\.com|taleo\.net|icims\.com|workable\.com/i.test(u) ||
    (/job|position|opening|hiring/i.test(t) && !/linkedin\.com\/in\//i.test(u))
  );
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function readTabText(tabId) {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => document.body.innerText,
  });
  return result?.result ?? '';
}

// ── Init: render both sections independently ───────────────
async function init() {
  // Hide all pills and all cards initially
  statusLinkedIn.hidden    = true;
  statusLinkedInJob.hidden = true;
  statusOtherJob.hidden    = true;
  statusOther.hidden       = true;
  showProfileCard();
  showJobCard();

  try {
    const tab   = await getActiveTab();
    const url   = tab?.url   ?? '';
    const title = tab?.title ?? '';

    // ── PROFILE SECTION ──────────────────────────────────
    if (isLinkedInProfile(url)) {
      statusLinkedIn.hidden = false;
      showProfileCard(cardImport);
    } else {
      // Show stored profile summary if one exists, otherwise instructions
      const { resumeProfile } = await chrome.storage.local.get('resumeProfile');
      if (resumeProfile) {
        renderProfile(resumeProfile);
        showProfileCard(cardSuccess);
      } else {
        showProfileCard(cardInstructions);
      }
    }

    // ── JOB SECTION ───────────────────────────────────────
    if (isLinkedInJob(url)) {
      statusLinkedInJob.hidden = false;
      const { resumeJob } = await chrome.storage.local.get('resumeJob');
      if (resumeJob?.sourceUrl === url) {
        renderJob(resumeJob);
        showJobCard(cardJobSuccess);
        getLatestProfile().then(p => { if (p) scoreJob(p, resumeJob); });
      } else {
        showJobCard(cardImportJob);
      }

    } else if (isOtherJobPage(url, title)) {
      const hostname = url.startsWith('http') ? new URL(url).hostname : url;
      statusOtherJobTxt.textContent = `Job page: ${hostname}`;
      statusOtherJob.hidden = false;
      showJobCard(cardImportJob);

    } else {
      // Not a recognised job page — still show the import button so the user
      // can import from any company career page regardless of URL structure.
      statusOtherText.textContent =
        url.startsWith('http') ? new URL(url).hostname : 'Not on a web page';
      statusOther.hidden = false;

      const { resumeJob } = await chrome.storage.local.get('resumeJob');
      if (resumeJob) {
        renderJob(resumeJob);
        showJobCard(cardJobSuccess);
        getLatestProfile().then(p => { if (p) scoreJob(p, resumeJob); });
      } else {
        // Show import button — user may be on any company career page
        showJobCard(cardImportJob);
      }
    }

  } catch (err) {
    statusOtherText.textContent = 'Could not read current tab';
    statusOther.hidden = false;
    showProfileCard(cardInstructions);
    showJobCard(cardJobHint);
  }
}

// ── Import LinkedIn profile ────────────────────────────────
async function importProfile() {
  showProfileCard(cardLoading);
  loadingTxt.textContent = 'Reading LinkedIn page…';

  try {
    const tab = await getActiveTab();

    if (!isLinkedInProfile(tab?.url ?? '')) {
      throw new Error('Please navigate to your LinkedIn profile page first.');
    }

    const pageText = await readTabText(tab.id);
    if (!pageText || pageText.length < 100) {
      throw new Error('Could not read the page. Make sure you are on your LinkedIn profile.');
    }

    loadingTxt.textContent = 'Analysing with AI…';

    const formData = new FormData();
    formData.append('linkedinText', pageText.slice(0, 12_000));
    formData.append('linkedinUrl', tab.url);

    const existing = await chrome.storage.local.get('resumeProfile');
    if (existing.resumeProfile) {
      formData.append('existingProfile', JSON.stringify(existing.resumeProfile));
    }

    const res = await fetch(`${API_BASE}/api/analyze-profile`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Server error ${res.status}`);
    }

    const { profile } = await res.json();

    await chrome.storage.local.set({ resumeProfile: profile });
    await syncProfileToWebApp(profile);

    renderProfile(profile);
    statusLinkedIn.hidden = false;
    showProfileCard(cardSuccess);

  } catch (err) {
    errorTxt.textContent = err.message || String(err);
    showProfileCard(cardError);
  }
}

// ── Import job posting ─────────────────────────────────────
async function importJob() {
  showJobCard(cardJobLoading);

  try {
    const tab = await getActiveTab();

    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        // Job title
        const titleSelectors = [
          'h1.job-details-jobs-unified-top-card__job-title',
          '.job-details-jobs-unified-top-card__job-title h1',
          'h1[class*="job-title"]',
          'h1',
        ];
        let jobTitle = '';
        for (const sel of titleSelectors) {
          const el = document.querySelector(sel);
          if (el?.innerText?.trim()) { jobTitle = el.innerText.trim(); break; }
        }

        // Company
        const companySelectors = [
          '.job-details-jobs-unified-top-card__company-name',
          '[class*="company-name"]',
          '.topcard__org-name-link',
        ];
        let company = '';
        for (const sel of companySelectors) {
          const el = document.querySelector(sel);
          if (el?.innerText?.trim()) { company = el.innerText.trim(); break; }
        }

        // Location
        const locationSelectors = [
          '.job-details-jobs-unified-top-card__bullet',
          '.topcard__flavor--bullet',
        ];
        let location = '';
        for (const sel of locationSelectors) {
          const el = document.querySelector(sel);
          if (el?.innerText?.trim()) { location = el.innerText.trim(); break; }
        }

        // Job description
        const descSelectors = [
          '#job-details',
          '.job-details__description',
          '[class*="description__text"]',
          '[class*="job-description"]',
          'section.description',
        ];
        let description = '';
        for (const sel of descSelectors) {
          const el = document.querySelector(sel);
          if (el?.innerText?.trim().length > 100) { description = el.innerText.trim(); break; }
        }

        // Hiring team / contacts
        const contactsSelectors = [
          '[class*="hirer-card"]',
          '[class*="job-insight-premium-hirer"]',
          '[class*="jobs-poster"]',
          '[class*="reach-out"]',
          '[class*="hiring-team"]',
          '[class*="recruiter"]',
        ];
        let contacts = '';
        for (const sel of contactsSelectors) {
          const el = document.querySelector(sel);
          if (el?.innerText?.trim()) { contacts = el.innerText.trim(); break; }
        }

        const fullText = document.body.innerText;
        return { jobTitle, company, location, description, contacts, fullText };
      },
    });

    const r = result?.result ?? {};
    const isLinkedIn = /linkedin\.com/i.test(tab?.url ?? '');

    const jobData = {
      jobTitle:       r.jobTitle || tab?.title || 'Job Posting',
      company:        r.company  || '',
      location:       r.location || '',
      jobDescription: r.description?.length > 200
        ? r.description
        : r.fullText?.slice(0, 12_000) ?? '',
      contacts:   r.contacts || '',
      sourceUrl:  tab?.url,
      sourceName: isLinkedIn ? 'LinkedIn' : (tab?.url ? new URL(tab.url).hostname : 'Job Board'),
      importedAt: new Date().toISOString(),
    };

    await chrome.storage.local.set({ resumeJob: jobData });
    await syncJobToWebApp(jobData);

    renderJob(jobData);
    showJobCard(cardJobSuccess);

    // Kick off scoring with the latest full profile (non-blocking)
    getLatestProfile().then(p => { if (p) scoreJob(p, jobData); });

  } catch (err) {
    jobErrorTxt.textContent = err.message || String(err);
    showJobCard(cardJobError);
  }
}

// ── Sync job to web app localStorage ──────────────────────
async function syncJobToWebApp(job) {
  try {
    const tabs = await chrome.tabs.query({ url: 'http://localhost:4000/*' });
    if (!tabs.length) return;
    const serialised = JSON.stringify(job);
    for (const tab of tabs) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (data) => {
          localStorage.setItem('resume_app_job', data);
          window.dispatchEvent(
            new StorageEvent('storage', { key: 'resume_app_job', newValue: data }),
          );
        },
        args: [serialised],
      });
    }
  } catch {
    // Non-fatal
  }
}

// ── Sync profile to web app localStorage ──────────────────
async function syncProfileToWebApp(profile) {
  try {
    const tabs = await chrome.tabs.query({ url: 'http://localhost:4000/*' });
    if (!tabs.length) return;
    const serialised = JSON.stringify(profile);
    for (const tab of tabs) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (data) => {
          try {
            const incoming = JSON.parse(data);
            const rawExisting = localStorage.getItem('resume_app_profile');
            const existing = rawExisting ? JSON.parse(rawExisting) : null;
            if (existing?.lastUpdated && incoming?.lastUpdated) {
              if (new Date(incoming.lastUpdated) <= new Date(existing.lastUpdated)) return;
            }
          } catch {}
          localStorage.setItem('resume_app_profile', data);
          window.dispatchEvent(
            new StorageEvent('storage', { key: 'resume_app_profile', newValue: data }),
          );
        },
        args: [serialised],
      });
    }
  } catch {
    // Non-fatal
  }
}

// ── Profile helpers ────────────────────────────────────────
/**
 * Always returns the most up-to-date profile.
 * Priority: web-app localStorage (has all uploaded files) > chrome.storage.local (LinkedIn only).
 * Also back-syncs to chrome.storage.local so future opens stay fresh.
 */
async function getLatestProfile() {
  try {
    const tabs = await chrome.tabs.query({ url: 'http://localhost:4000/*' });
    if (tabs.length) {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        func: () => {
          const raw = localStorage.getItem('resume_app_profile');
          return raw ? JSON.parse(raw) : null;
        },
      });
      const webProfile = res?.result;
      if (webProfile) {
        // Keep extension storage in sync so scoring works even when web app is closed
        await chrome.storage.local.set({ resumeProfile: webProfile });
        return webProfile;
      }
    }
  } catch {}
  // Fall back to what the extension stored during the last LinkedIn import
  const { resumeProfile } = await chrome.storage.local.get('resumeProfile');
  return resumeProfile ?? null;
}

// ── Match scoring ──────────────────────────────────────────
async function scoreJob(profile, jobData) {
  // Use cached score if available for this job
  if (jobData.score) {
    renderScore(jobData.score);
    return;
  }

  $('score-loading').hidden = false;
  $('score-result').hidden  = true;

  try {
    const res = await fetch(`${API_BASE}/api/score-match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile,
        jobDescription: jobData.jobDescription,
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Server error ${res.status}`);
    }

    const score = await res.json();

    // Cache score with the stored job so we don't re-score on panel reopen
    const updatedJob = { ...jobData, score };
    await chrome.storage.local.set({ resumeJob: updatedJob });

    $('score-loading').hidden = true;
    renderScore(score);

  } catch (err) {
    $('score-loading').hidden = true;
    // Show a subtle error note inside the score area
    const wrap = $('score-result');
    wrap.innerHTML = `<hr class="divider"><p style="font-size:11.5px;color:#9ca3af">⚠ Could not score match: ${err.message}</p>`;
    wrap.hidden = false;
  }
}

function renderScore(score) {
  const { contentScore, requirementsScore, totalScore, unmetRequirements, contentReasoning, verdict } = score;

  // Ring / bar colour
  const colorClass = totalScore >= 90 ? 'green' : totalScore >= 70 ? 'yellow' : 'red';
  const barColor   = totalScore >= 90 ? '#22c55e' : totalScore >= 70 ? '#f59e0b' : '#ef4444';

  const ring = $('score-ring');
  ring.className = `score-ring ${colorClass}`;
  $('score-num').textContent = String(totalScore);

  // Verdict badge
  const badge = $('verdict-badge');
  badge.className = `verdict-badge ${colorClass}`;
  badge.textContent = verdict;

  // Progress bars (content: out of 30, req: out of 70)
  $('bar-content').style.width      = `${(contentScore / 30) * 100}%`;
  $('bar-content').style.background = barColor;
  $('val-content').textContent      = `${contentScore}/30`;

  $('bar-req').style.width      = `${(requirementsScore / 70) * 100}%`;
  $('bar-req').style.background = barColor;
  $('val-req').textContent      = `${requirementsScore}/70`;

  // Reasoning
  $('score-reasoning').textContent = contentReasoning || '';

  // Unmet requirements
  const unmetBox  = $('score-unmet');
  const unmetList = $('score-unmet-list');
  if (unmetRequirements?.length) {
    unmetList.innerHTML = unmetRequirements.map(r => `<li>${r}</li>`).join('');
    unmetBox.hidden = false;
  } else {
    unmetBox.hidden = true;
  }

  $('score-result').hidden = false;
}

// ── Render helpers ─────────────────────────────────────────
function renderProfile(profile) {
  $('profile-name').textContent  = profile.name  || '—';
  $('profile-title').textContent = profile.title || '';

  const stats = [];
  if (profile.experience?.length) stats.push(`${profile.experience.length} jobs`);
  if (profile.education?.length)  stats.push(`${profile.education.length} degrees`);
  if (profile.skills?.length)     stats.push(`${profile.skills.length} skill groups`);
  if (profile.projects?.length)   stats.push(`${profile.projects.length} projects`);

  $('profile-stats').innerHTML = stats
    .map((s) => `<span class="stat-badge">${s}</span>`)
    .join('');
}

function renderJob(job) {
  $('job-title-text').textContent  = job.jobTitle || 'Job Posting';
  $('job-company-text').textContent = [job.company, job.location].filter(Boolean).join(' · ');

  const contactsBox = $('job-contacts-box');
  if (job.contacts) {
    contactsBox.textContent = job.contacts;
    contactsBox.hidden = false;
  } else {
    contactsBox.hidden = true;
  }

  $('open-generate-link').href = 'http://localhost:4000/generate';
}

// ── Button handlers ────────────────────────────────────────
btnImport.addEventListener('click', importProfile);
btnRetry.addEventListener('click', importProfile);

btnImportJob.addEventListener('click', importJob);
btnRetryJob.addEventListener('click', importJob);

btnImportAnotherJob.addEventListener('click', async () => {
  await chrome.storage.local.remove('resumeJob');
  // Reset score UI for next job
  $('score-loading').hidden = true;
  $('score-result').hidden  = true;
  // Re-run only the job section part of init
  const tab   = await getActiveTab().catch(() => null);
  const url   = tab?.url   ?? '';
  const title = tab?.title ?? '';

  statusLinkedInJob.hidden = true;
  statusOtherJob.hidden    = true;

  if (isLinkedInJob(url)) {
    statusLinkedInJob.hidden = false;
    showJobCard(cardImportJob);
  } else if (isOtherJobPage(url, title)) {
    const hostname = url.startsWith('http') ? new URL(url).hostname : url;
    statusOtherJobTxt.textContent = `Job page: ${hostname}`;
    statusOtherJob.hidden = false;
    showJobCard(cardImportJob);
  } else {
    // Always show import button — any page might be a job posting
    showJobCard(cardImportJob);
  }
});

// ── Boot ───────────────────────────────────────────────────
init();
