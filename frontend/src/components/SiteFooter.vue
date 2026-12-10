<template>
  <footer class="usa-identifier">
    <section
      class="usa-identifier__section usa-identifier__section--masthead"
      aria-label="Agency identifier"
    >
      <div class="usa-identifier__container">
        <div class="usa-identifier__logos">
          <a href="https://www.cisa.gov/" class="usa-identifier__logo">
            <img
              class="usa-identifier__logo-img"
              src="/cisa-seal.svg"
              alt="CISA seal"
            />
          </a>
        </div>
        <section class="usa-identifier__identity" aria-label="Agency description">
          <p class="usa-identifier__identity-domain">cyhy-enrollment (development)</p>
          <p class="usa-identifier__identity-disclaimer">
            An official website of the
            <a href="https://www.cisa.gov/">
              Cybersecurity and Infrastructure Security Agency
            </a>
          </p>
        </section>
      </div>
    </section>
    <nav
      class="usa-identifier__section usa-identifier__section--required-links"
      aria-label="Important links"
    >
      <div class="usa-identifier__container">
        <ul class="usa-identifier__required-links-list">
          <li
            v-for="[label, href] in [
              ['About CISA', 'https://www.cisa.gov/about'],
              ['Accessibility', 'https://www.dhs.gov/accessibility'],
              ['FOIA requests', 'https://www.cisa.gov/foia'],
              ['No FEAR Act data', 'https://www.cisa.gov/cisa-no-fear-act-reporting'],
              ['Office of Inspector General', 'https://www.oig.dhs.gov/'],
              ['Privacy policy', 'https://www.cisa.gov/privacy-policy'],
            ]"
            :key="label"
            class="usa-identifier__required-links-item"
          >
            <a :href="href" class="usa-identifier__required-link usa-link">
              {{ label }}
            </a>
          </li>
        </ul>
      </div>
    </nav>
    <section
      class="usa-identifier__section usa-identifier__section--usagov"
      aria-label="U.S. government information and services"
    >
      <div class="usa-identifier__container">
        <div class="usa-identifier__usagov-description">
          Looking for U.S. government information and services?
        </div>
        <a href="https://www.usa.gov/" class="usa-link">Visit USA.gov</a>
      </div>
    </section>
  </footer>
</template>
