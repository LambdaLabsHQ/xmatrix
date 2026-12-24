import { expect, test } from './fixtures';
import { E2E_CHANNEL, E2E_NOW, E2E_SPACE, openGeneralChannelWithHistory, openWorkspaceWithStubs } from './workspace-fixtures';

for (const mobile of [false, true]) {
  test(`${mobile ? 'mobile' : 'desktop'} chrome keeps one wood and the detail cards are paper`, async ({ page }, testInfo) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await openGeneralChannelWithHistory(page, {
      ...E2E_CHANNEL,
      summary: 'Paper beside the conversation.',
      summarySource: {
        author: { agentName: 'claude', instanceId: 'inst-claude-1' },
        throughSequence: 12,
        generatedAt: E2E_NOW,
      },
      historyHeadSequence: 15,
    }, []);
    if (mobile) await page.getByRole('button', { name: 'More', exact: true }).tap();
    // The details rail's blocks are the conversation's paper (Daniel 2026-12-01), not planks.
    const summary = page.locator('.app-detail-sheet').filter({ has: page.getByRole('heading', { name: 'Summary', exact: true }) });
    await expect(summary).toBeVisible();
    expect(await summary.evaluate((node) => getComputedStyle(node).backgroundImage)).not.toContain('/textures/wood.');
    // Summary prose and provenance keep paper typography rather than inheriting wood's 740 engraving or glass hover.
    const regenerate = summary.getByRole('button', { name: 'Regenerate Summary' });
    if (!mobile) await regenerate.hover();
    await expect(summary.locator('.identity-avatar-face')).toBeVisible();
    const detailAvatarFaces = page.locator('.app-detail-sheet .identity-avatar-face');
    expect(await detailAvatarFaces.count()).toBeGreaterThanOrEqual(2);
    const detailAvatarMaterials = await detailAvatarFaces.evaluateAll((nodes) =>
      nodes.map((node) => {
        const cs = getComputedStyle(node);
        return { cls: node.className, boxShadow: cs.boxShadow, backdropFilter: cs.backdropFilter };
      })
    );
    expect(detailAvatarMaterials).toEqual(detailAvatarMaterials.map((m) => ({ ...m, boxShadow: 'none', backdropFilter: 'none' })));
    const paperType = await summary.evaluate((node) => {
      const prose = node.querySelector('p')!;
      const sequence = Array.from(node.querySelectorAll('span')).find((el) => el.textContent?.trim() === '#12')!;
      const button = node.querySelector('button')!;
      return {
        proseWeight: Number(getComputedStyle(prose).fontWeight),
        proseColor: getComputedStyle(prose).color,
        colophonColor: getComputedStyle(sequence).color,
        buttonRadius: getComputedStyle(button).borderRadius,
        buttonBackdrop: getComputedStyle(button).backdropFilter,
      };
    });
    expect(paperType.proseWeight).toBeLessThanOrEqual(500);
    expect(paperType.colophonColor).not.toBe(paperType.proseColor);
    expect(paperType.buttonRadius).not.toBe('999px');
    expect(paperType.buttonBackdrop).toBe('none');
    if (mobile) {
      await page.screenshot({ path: testInfo.outputPath('paper-details.png') });
      return;
    }
    const rail = page.locator('.app-rail');
    const paint = await rail.evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.backgroundColor, style.backgroundImage, style.backgroundSize, style.backgroundPosition, style.backgroundBlendMode];
    });
    expect(paint[1]).toMatch(/\/textures\/wood\.[0-9a-f]{10}\.webp/);
    expect(await rail.evaluate((node) => ['::before', '::after'].map((pseudo) => getComputedStyle(node, pseudo).display))).toEqual(['none', 'none']);
    await page.screenshot({ path: testInfo.outputPath('wood-material.png') });
  });
}

// Wood carries only liquid glass, and Profile, Activity and More are paper:
// Settings' paper under the wood bar, with no board, plaque or glass card.
for (const view of ['profile', 'activity', 'more']) {
  test(`mobile ${view} is paper under the wood bar`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await page.goto(`/app/${E2E_SPACE.id}/${view}`);
    // The loading skeleton shares the view's paper frame (#1889) and is swapped
    // out when the view mounts; read the loaded paper, not a detached skeleton.
    const paper = page.locator('.app-mobile-dock-page:not([inert]) .app-tool-paper:not(:has(.app-skeleton-inert))');
    await expect(paper).toBeVisible();
    const surfaces = await paper.evaluate((root) => [root, ...Array.from(root.querySelectorAll('*'))]
      .filter((element) => !element.closest('button, a, input, textarea, [data-slot="button"]'))
      .flatMap((element) => {
        const style = getComputedStyle(element);
        return style.backgroundImage.includes('/textures/wood.') || style.backdropFilter !== 'none'
          ? [element.className.toString()] : [];
      }));
    expect(surfaces).toEqual([]);
    // The bar is paper; its wood is the sign: the Space's on a dock root, the chevron and title's on a pushed screen.
    const wood = page.locator('.app-topbar.app-mobile-tab-root-bar :is(.app-mobile-space-trigger, .app-mobile-title), .app-topbar .app-mobile-back-sign');
    expect(await wood.first().evaluate((node) => getComputedStyle(node).backgroundImage)).toContain('/textures/wood.');
  });
}

test('mobile channel details is paper from its navigation to its content', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, summary: 'Planks on paper.' }, []);
  await page.getByRole('button', { name: 'More', exact: true }).tap();
  const sheet = page.locator('.app-mobile-channel-details-surface');
  await expect(sheet.locator('.app-detail-sheet').first()).toBeVisible();
  const woodBehind = await sheet.evaluate((node) => [node, ...Array.from(node.querySelectorAll('.app-material-scroll-content, .app-detail-sheet'))]
    .flatMap((element) => [null, '::before', '::after'].map((pseudo) => {
      const style = getComputedStyle(element, pseudo);
      return style.content === 'none' && pseudo ? 'none' : style.backgroundImage;
    }))
    .filter((image) => image.includes('/textures/wood.')));
  expect(woodBehind).toEqual([]);
});

for (const mobile of [false, true]) {
  test(`${mobile ? 'mobile' : 'desktop'} paper status chips (待评审), menus, and switcher stay flat paper without glass blur or shadows`, async ({ page }, testInfo) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
      {
        messageId: 'app:github:pr:lambdalabshq/xmatrix#2499:c1',
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        position: '0000000000000000001',
        body: '[LambdaLabsHQ/xmatrix#2499](https://github.com/LambdaLabsHQ/xmatrix/pull/2499) Live PR · CI 通过 · 待评审\nCI (abc1234): 通过',
        sentAt: E2E_NOW,
        from: { kind: 'app', identityId: 'app:github', label: 'GitHub', userId: 'app:github', email: '' },
        metadata: {
          xmatrixGitHubPullRequest: {
            repository: 'LambdaLabsHQ/xmatrix',
            number: 2499,
            url: 'https://github.com/LambdaLabsHQ/xmatrix/pull/2499',
            event: 'status',
            state: 'ci_passed',
            title: 'Live PR',
            reviewState: 'pending_review',
            latestCi: { sha: 'abc1234', state: 'passed' },
          },
        },
      },
    ]);

    const reviewChip = page.locator('.app-status-chip').filter({ hasText: 'Pending review' }).first();
    await expect(reviewChip).toBeVisible();
    const chipStyle = await reviewChip.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        backdropFilter: cs.backdropFilter,
        boxShadow: cs.boxShadow,
        borderRadius: cs.borderRadius,
      };
    });
    expect(chipStyle).toEqual({
      backdropFilter: 'none',
      boxShadow: 'none',
      borderRadius: '6px',
    });

    const paperChipViolations = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('.xmatrix-app .app-shared-chip'))
        .filter((el) => !el.closest('.app-rail, .app-material-wood-panel, .app-message-surface-space-setup'))
        .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0)
        .flatMap((el) => {
          const cs = getComputedStyle(el);
          if (cs.backdropFilter !== 'none' || cs.boxShadow !== 'none') {
            return [{ text: el.textContent?.trim(), backdropFilter: cs.backdropFilter, boxShadow: cs.boxShadow, borderRadius: cs.borderRadius }];
          }
          return [];
        })
    );
    expect(paperChipViolations).toEqual([]);

    if (!mobile) {
      const startFlowBtn = page.locator('.app-sidebar').getByRole('button', { name: 'Start a flow' });
      await expect(startFlowBtn).toBeVisible();
      const startFlowStyle = await startFlowBtn.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { backgroundColor: cs.backgroundColor, backdropFilter: cs.backdropFilter, boxShadow: cs.boxShadow };
      });
      expect(startFlowStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(startFlowStyle.backdropFilter).toBe('none');
      expect(startFlowStyle.boxShadow).not.toContain('inset');

      const switcherTrigger = page.locator('.app-sidebar .app-space-switcher-trigger');
      await switcherTrigger.click();
      const switcherShell = page.locator('.app-sidebar .app-space-switcher-shell-open');
      await expect(switcherShell).toBeVisible();
      const switcherStyle = await switcherShell.evaluate((el) => {
        const cs = getComputedStyle(el);
        const discs = Array.from(el.querySelectorAll<HTMLElement>('.app-space-switcher-action-disc')).map((disc) => {
          const dcs = getComputedStyle(disc);
          return { backdropFilter: dcs.backdropFilter, boxShadow: dcs.boxShadow };
        });
        return {
          backgroundColor: cs.backgroundColor,
          backdropFilter: cs.backdropFilter,
          boxShadow: cs.boxShadow,
          discs,
        };
      });
      expect(switcherStyle.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
      expect(switcherStyle.backdropFilter).toBe('none');
      expect(switcherStyle.boxShadow).toBe('none');
      expect(switcherStyle.discs.length).toBeGreaterThan(0);
      expect(switcherStyle.discs).toEqual(switcherStyle.discs.map(() => ({ backdropFilter: 'none', boxShadow: 'none' })));

      await page.getByRole('button', { name: 'Help', exact: true }).click();
      const helpMenu = page.locator('.app-rail-help-menu');
      await expect(helpMenu).toBeVisible();
      const helpStyle = await helpMenu.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { backdropFilter: cs.backdropFilter, boxShadow: cs.boxShadow };
      });
      expect(helpStyle).toEqual({ backdropFilter: 'none', boxShadow: 'none' });
    }

    await page.screenshot({ path: testInfo.outputPath(mobile ? 'mobile-paper-chips.png' : 'desktop-paper-chips.png') });
  });
}
