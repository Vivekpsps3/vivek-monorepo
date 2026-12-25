import { expect, test } from './fixtures';

test.use({trace: 'off', screenshot: 'off'});

const PASSPHRASE = 'synthetic keys passphrase';

async function signingWraps(passphrase: string) {
  const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const wrapping = await crypto.subtle.deriveKey(
    {name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000},
    material,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt'],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, wrapping, pkcs8));
  const packed = new Uint8Array(iv.length + ciphertext.length);
  packed.set(iv, 0);
  packed.set(ciphertext, iv.length);
  const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
  return {kdf_salt_b64: b64(salt), kdf_iterations: 600000, wrapped_private_key_b64: b64(packed), recovery_wrapped_private_key_b64: ''};
}

test('Settings API keys show empty state, one-time reveal, prefix list, rotate, and revoke', async ({page, request}) => {
  expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
  const wraps = await signingWraps(PASSPHRASE);

  let minted = false;
  let rotated = false;
  const meta = {id: 1, name: 'Automation', prefix: 'vk_usr_dev_abcd1234', last4: 'wxyz', scopes: ['account:read'], expires_at: '2027-03-25T00:00:00', revoked_at: null, last_used_at: null, overlap_until: null};
  await page.route('**/api/account/api-keys{,/**}', async route => {
    const method = route.request().method();
    const path = new URL(route.request().url()).pathname;
    if (method === 'GET') return route.fulfill({json: minted ? [{...meta, last4: rotated ? 'abcd' : 'wxyz'}] : []});
    if (method === 'DELETE') {
      minted = false;
      return route.fulfill({status: 204});
    }
    minted = true;
    if (path.endsWith('/rotate')) {
      rotated = true;
      return route.fulfill({json: {...meta, last4: 'abcd', token: 'vk_usr_dev_abcd1234_rotatedsynthetic'}});
    }
    if (path.endsWith('/renew')) return route.fulfill({json: meta});
    return route.fulfill({status: 201, json: {...meta, token: 'vk_usr_dev_abcd1234_syntheticsecret'}});
  });
  await page.route('**/api/account/finance-api', route => route.fulfill({json: {enabled: false}}));
  await page.route('**/api/auth/passwordless/wraps', route => route.fulfill({json: {auth: wraps}}));
  await page.route('**/api/auth/passwordless/challenge', async route => {
    const body = route.request().postDataJSON() as {purpose?: string};
    return route.fulfill({json: {challenge_id: 'chal', challenge: 'nonce', message: `vault-auth-v1\nhttps://example.test\nchal\n${body.purpose ?? 'api_key_mint'}\n2099-01-01T00:00:00`, expires_at: '2099-01-01T00:00:00'}});
  });

  await page.goto('/settings/keys');
  await expect(page.getByRole('heading', {level: 1, name: 'API keys'})).toBeVisible();
  await expect(page.getByText('No API keys.')).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Finance API access'})).toBeVisible();
  await expect(page.getByText('Locking the vault does not disable the API.')).toBeVisible();

  await page.getByLabel('Vault passphrase').fill(PASSPHRASE);
  await page.getByRole('button', {name: 'Create key'}).click();
  const field = page.getByLabel('One-time API key');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue('vk_usr_dev_abcd1234_syntheticsecret');
  await page.getByRole('button', {name: 'Copy key'}).click();
  await expect(page.getByRole('status').filter({hasText: /copied|Select and copy/})).toBeVisible();
  await page.getByRole('button', {name: 'Hide key'}).click();
  await expect(field).toHaveCount(0);
  await expect(page.getByText('vk_usr_dev_abcd1234…wxyz')).toBeVisible();
  await expect(page.getByText('syntheticsecret')).toHaveCount(0);

  await page.getByLabel('Vault passphrase').fill(PASSPHRASE);
  await page.getByRole('button', {name: 'Rotate Automation'}).click();
  await page.getByRole('dialog', {name: 'Rotate API key?'}).getByRole('button', {name: 'Rotate key'}).click();
  await expect(page.getByLabel('One-time API key')).toHaveValue('vk_usr_dev_abcd1234_rotatedsynthetic');
  await page.getByRole('button', {name: 'Hide key'}).click();
  await page.getByRole('button', {name: 'Revoke Automation'}).click();
  await page.getByRole('dialog', {name: 'Revoke API key?'}).getByRole('button', {name: 'Revoke key'}).click();
  await expect(page.getByText('No API keys.')).toBeVisible();
});
