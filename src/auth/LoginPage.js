class LoginPage {
  constructor(page) {
    this.page = page;
  }

  async goto(url) {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  async loginWith(username, password, { stepPauseMs = 0 } = {}) {
    await this.page.getByPlaceholder('username').fill(username);
    if (stepPauseMs > 0) {
      await this.page.waitForTimeout(stepPauseMs);
    }
    await this.page.getByPlaceholder('********').fill(password);
    if (stepPauseMs > 0) {
      await this.page.waitForTimeout(stepPauseMs);
    }
    await this.page.getByRole('button', { name: 'Login' }).click();
  }

  async expectLoginFormVisible() {
    await this.page.getByPlaceholder('username').waitFor({ state: 'visible', timeout: 15000 });
    await this.page.getByPlaceholder('********').waitFor({ state: 'visible', timeout: 15000 });
    await this.page.getByRole('button', { name: 'Login' }).waitFor({ state: 'visible', timeout: 15000 });
  }

  async expectErrorMessage(textPattern = /invalid|incorrect|error|fallo/i) {
    const errorLocator = this.page
      .locator('.alert, .error, .alert-danger, [role="alert"]')
      .or(this.page.getByText(textPattern));
    await errorLocator.first().waitFor({ state: 'visible', timeout: 10000 });
    return errorLocator.first();
  }

  async logout() {
    const logoutBtn = this.page
      .getByRole('button', { name: /logout|salir|cerrar sesión/i })
      .or(this.page.getByRole('link', { name: /logout|salir|cerrar sesión/i }))
      .or(this.page.locator('a[href*="logout"]'));
    await logoutBtn.first().click();
  }

  async expectLoggedOut(authPath = '/login.php') {
    const urlPattern = new RegExp(`${authPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
    await this.page.waitForURL(urlPattern, { timeout: 15000 });
    await this.expectLoginFormVisible();
  }
}

module.exports = { LoginPage };

