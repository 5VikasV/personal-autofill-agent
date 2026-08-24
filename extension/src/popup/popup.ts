import { ProfileStore } from '../profile/profileStore';
import { FieldMatchResult } from '../matcher/types';
import { flattenProfile, unflattenProfile } from '../profile/defaultProfile';

const profileStore = new ProfileStore();
let currentMatches: FieldMatchResult[] = [];
let selectedMatchIds = new Set<string>();

document.addEventListener('DOMContentLoaded', async () => {
  setupTabs();
  setupProfileTab();
  setupAutofillTab();
  
  // Auto-scan on popup open
  await scanActiveTab();
});

function setupTabs() {
  const autofillBtn = document.getElementById('tab-autofill-btn')!;
  const profileBtn = document.getElementById('tab-profile-btn')!;
  const autofillTab = document.getElementById('tab-autofill')!;
  const profileTab = document.getElementById('tab-profile')!;

  autofillBtn.addEventListener('click', () => {
    autofillBtn.classList.add('active');
    profileBtn.classList.remove('active');
    autofillTab.classList.remove('hidden');
    profileTab.classList.add('hidden');
  });

  profileBtn.addEventListener('click', async () => {
    profileBtn.classList.add('active');
    autofillBtn.classList.remove('active');
    profileTab.classList.remove('hidden');
    autofillTab.classList.add('hidden');
    await loadProfileIntoUI();
  });
}

function setupAutofillTab() {
  const scanBtn = document.getElementById('scan-btn')!;
  const autofillBtn = document.getElementById('autofill-btn')!;

  scanBtn.addEventListener('click', async () => {
    await scanActiveTab();
  });

  autofillBtn.addEventListener('click', async () => {
    await executeAutofill();
  });
}

async function scanActiveTab() {
  showStatus('Scanning webpage for form fields...', 'info');

  if (typeof chrome === 'undefined' || !chrome.tabs) {
    showStatus('Web extension API not available (browser context required)', 'info');
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    showStatus('No active browser tab detected', 'info');
    return;
  }

  const profile = await profileStore.getProfile();

  chrome.tabs.sendMessage(tab.id, { type: 'SCAN_FORM', profile }, (response) => {
    if (chrome.runtime.lastError) {
      showStatus('Please refresh the Google Form page to inject autofill listener', 'info');
      return;
    }

    if (response && response.success) {
      currentMatches = response.matches || [];
      renderFieldList(currentMatches);
      showStatus(`Found ${response.fieldsCount} field(s). Ready for review.`, 'success');
    } else {
      showStatus(response?.error || 'Failed to scan form fields', 'info');
    }
  });
}

function renderFieldList(matches: FieldMatchResult[]) {
  const container = document.getElementById('field-list-container')!;
  const statDetected = document.getElementById('stat-detected')!;
  const statMatched = document.getElementById('stat-matched')!;
  const statUnmatched = document.getElementById('stat-unmatched')!;
  const autofillBtn = document.getElementById('autofill-btn') as HTMLButtonElement;

  container.innerHTML = '';
  selectedMatchIds.clear();

  let matchedCount = 0;
  let unmatchedCount = 0;

  matches.forEach((match) => {
    const isMatched = match.profileKey !== null && match.value !== null;
    if (isMatched) {
      matchedCount++;
      selectedMatchIds.add(match.fieldId);
    } else {
      unmatchedCount++;
    }

    const item = document.createElement('div');
    item.className = 'field-item';

    const badgeClass = match.matchMethod === 'exact_match' || match.matchMethod === 'exact_alias'
      ? 'badge-exact'
      : match.matchMethod === 'token_similarity'
      ? 'badge-token'
      : 'badge-unmatched';

    const badgeLabel = match.profileKey ? `${match.matchMethod.replace('_', ' ')} (${Math.round(match.confidence * 100)}%)` : 'unmatched';
    const previewValue = match.value !== null && match.value !== undefined ? String(match.value) : '<em>Empty / Untouched</em>';

    item.innerHTML = `
      <input type="checkbox" class="field-checkbox" data-id="${match.fieldId}" ${isMatched ? 'checked' : ''} ${!match.profileKey ? 'disabled' : ''} />
      <div class="field-info">
        <div class="field-header">
          <span class="field-label">${escapeHtml(match.fieldLabel)}</span>
          <span class="badge ${badgeClass}">${badgeLabel}</span>
        </div>
        <div style="font-size: 11px; color: #94a3b8;">${match.profileKey ? `Mapped to: ${match.profileKey}` : 'No profile key matched'}</div>
        <div class="field-value">${previewValue}</div>
      </div>
    `;

    const checkbox = item.querySelector<HTMLInputElement>('.field-checkbox')!;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) {
        selectedMatchIds.add(match.fieldId);
      } else {
        selectedMatchIds.delete(match.fieldId);
      }
      autofillBtn.disabled = selectedMatchIds.size === 0;
    });

    container.appendChild(item);
  });

  statDetected.textContent = String(matches.length);
  statMatched.textContent = String(matchedCount);
  statUnmatched.textContent = String(unmatchedCount);

  autofillBtn.disabled = selectedMatchIds.size === 0;
}

async function executeAutofill() {
  if (selectedMatchIds.size === 0) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;

  const approvedMatches = currentMatches.filter((m) => selectedMatchIds.has(m.fieldId));

  chrome.tabs.sendMessage(tab.id, { type: 'FILL_FORM', approvedMatches }, (response) => {
    if (response && response.success && response.report) {
      const { filledCount, skippedCount } = response.report;
      showStatus(`Successfully filled ${filledCount} field(s). (${skippedCount} skipped/untouched)`, 'success');
    } else {
      showStatus(response?.error || 'Error executing autofill', 'info');
    }
  });
}

function setupProfileTab() {
  const saveBtn = document.getElementById('save-profile-btn')!;
  const resetBtn = document.getElementById('reset-profile-btn')!;

  saveBtn.addEventListener('click', async () => {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('.input-field[data-key]'));
    const flattened: Record<string, string | number> = {};

    inputs.forEach((input) => {
      const key = input.getAttribute('data-key')!;
      const val = input.value.trim();
      const numVal = Number(val);
      flattened[key] = !isNaN(numVal) && val !== '' ? numVal : val;
    });

    const updatedProfile = unflattenProfile(flattened);
    await profileStore.saveProfile(updatedProfile);
    showStatus('Profile updated successfully!', 'success');
  });

  resetBtn.addEventListener('click', async () => {
    await profileStore.resetToDefault();
    await loadProfileIntoUI();
    showStatus('Profile reset to default sample values.', 'info');
  });
}

async function loadProfileIntoUI() {
  const container = document.getElementById('profile-fields-container')!;
  const profile = await profileStore.getProfile();
  const flattened = flattenProfile(profile);

  container.innerHTML = '';

  for (const [dotKey, value] of Object.entries(flattened)) {
    const row = document.createElement('div');
    row.className = 'input-row';
    row.innerHTML = `
      <label class="input-label">${dotKey}</label>
      <input type="text" class="input-field" data-key="${dotKey}" value="${escapeHtml(value !== null && value !== undefined ? String(value) : '')}" />
    `;
    container.appendChild(row);
  }
}

function showStatus(msg: string, type: 'info' | 'success') {
  const statusEl = document.getElementById('status-message')!;
  statusEl.className = `status-banner status-${type}`;
  statusEl.innerHTML = `<span>${escapeHtml(msg)}</span>`;
  statusEl.classList.remove('hidden');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
