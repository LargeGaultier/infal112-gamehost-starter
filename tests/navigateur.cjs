// Vérification facultative sur le poste, avec Chrome et Playwright.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const { poste } = await import('./support.mjs')
  const h = await poste()
  let navigateur
  try {
    const racine = await h.lancer()
    navigateur = await chromium.launch({ channel: 'chrome', headless: true })
    const contexte = await navigateur.newContext({ viewport: { width: 1360, height: 910 } })
    const erreurs = []
    contexte.on('page', (p) => {
      p.setDefaultTimeout(16000)
      p.on('pageerror', (e) => erreurs.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') erreurs.push(m.text())
      })
    })
    const p = await contexte.newPage()
    const voir = (page, id, texte) =>
      page.waitForFunction(
        ([selector, t]) => document.querySelector(selector)?.textContent.includes(t),
        [id, texte],
      )
    async function capture(page, nom) {
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Débordement sur ' + nom,
      )
      await page.screenshot({ path: '.tmp/' + nom + '.png', fullPage: true })
    }
    await p.goto(racine)
    await voir(p, '#louer', '300')
    await capture(p, 'accueil')
    await p.click('#louer')
    await voir(p, '#actives h2', 'Votre salle est prête')
    await voir(p, '#solde', '700')
    await capture(p, 'location')
    await p.reload()
    const joueurs = []
    for (let n = 0; n < 2; n++) {
      const [page] = await Promise.all([p.waitForEvent('popup'), p.locator('#actives a').nth(n).click()])
      await voir(page, '#who', 'Joueur ' + (n + 1))
      joueurs.push(page)
    }
    for (let manche = 0; manche < 5; manche++) {
      const a = joueurs[manche % 2],
        b = joueurs[1 - (manche % 2)]
      await voir(a, '#role', 'dicter')
      await voir(b, '#role', 'reproduire')
      const code = await a.locator('#code span').allInnerTexts()
      if (!manche) {
        await capture(a, 'directions')
        await capture(b, 'touches')
      }
      for (const [i, touche] of code.entries()) {
        await b.locator('#keys button').nth(['↑', '→', '↓', '←'].indexOf(touche)).click()
        await b.waitForFunction(
          ([i, manche]) =>
            i === 3
              ? document.querySelector('#score').textContent.startsWith(manche + 1 + ' /')
              : document.querySelectorAll('#code span')[i].textContent !== '·',
          [i, manche],
        )
      }
    }
    await voir(joueurs[0], '#role', 'réussie')
    await Promise.all(joueurs.map((j) => j.close()))
    await p.setViewportSize({ width: 390, height: 844 })
    await capture(p, 'mobile')
    await p.selectOption('#profil', 'Lou')
    await voir(p, '#dispo', 'occupées')
    await p.selectOption('#profil', 'Sam')
    p.on('dialog', (d) => d.accept())
    await p.click('#actives button')
    await voir(p, '#liste', 'Terminée')
    await voir(p, '#dispo', 'disponible')
    await p.selectOption('#profil', 'Alex')
    await voir(p, '#dispo', 'insuffisant')
    assert.equal(await p.isDisabled('#louer'), true)
    await p.click('#reset')
    await voir(p, '#session', '2')
    await p.selectOption('#profil', 'Sam')
    await voir(p, '#solde', '000')
    await p.setViewportSize({ width: 320, height: 680 })
    await capture(p, 'petit')
    assert.deepEqual(erreurs, [])
    console.log(
      'Chrome OK · location, deux fenêtres, cinq manches, trois profils, nouvelle démo et affichage mobile',
    )
  } finally {
    await navigateur?.close()
    await h.fermer()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
