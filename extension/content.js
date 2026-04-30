/**
 * Content script — injected into localhost:4000/* at document_start.
 *
 * Syncs the extension's LinkedIn-imported profile to the web app's localStorage,
 * BUT only if the extension profile is NEWER than what's already in localStorage.
 * This prevents a stale LinkedIn-only profile from overwriting a richer profile
 * the user built by uploading additional files in the web app.
 */
chrome.storage.local.get('resumeProfile', (result) => {
  if (!result.resumeProfile) return;
  try {
    const extProfile  = result.resumeProfile;
    const rawWeb      = localStorage.getItem('resume_app_profile');
    const webProfile  = rawWeb ? JSON.parse(rawWeb) : null;

    // Only overwrite the web app profile if the extension's copy is strictly newer
    if (webProfile?.lastUpdated && extProfile?.lastUpdated) {
      const webDate = new Date(webProfile.lastUpdated).getTime();
      const extDate = new Date(extProfile.lastUpdated).getTime();
      if (extDate <= webDate) return;   // web app profile is same age or newer — keep it
    }

    localStorage.setItem('resume_app_profile', JSON.stringify(extProfile));
  } catch (_) {
    // localStorage unavailable in this context — safe to ignore
  }
});
