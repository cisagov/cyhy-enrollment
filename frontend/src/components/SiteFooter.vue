<script setup lang="ts">
import { useI18n } from "vue-i18n";

const { t } = useI18n({ useScope: "global" });

const LINKS: Array<[string, string]> = [
  ["footer.links.about", "https://www.cisa.gov/about"],
  ["footer.links.accessibility", "https://www.dhs.gov/accessibility"],
  ["footer.links.foia", "https://www.cisa.gov/foia"],
  ["footer.links.nofear", "https://www.cisa.gov/cisa-no-fear-act-reporting"],
  ["footer.links.oig", "https://www.oig.dhs.gov/"],
  ["footer.links.privacy", "https://www.cisa.gov/privacy-policy"],
  ["footer.links.github", "https://github.com/cisagov"],
];
</script>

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
        <section
          class="usa-identifier__identity"
          aria-label="Agency description"
        >
          <p class="usa-identifier__identity-domain">
            {{ t("footer.domain") }}
          </p>
          <p class="usa-identifier__identity-disclaimer">
            {{ t("footer.official") }}
            <a href="https://www.cisa.gov/">{{ t("footer.agencyLink") }}</a>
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
            v-for="[key, href] in LINKS"
            :key="key"
            class="usa-identifier__required-links-item"
          >
            <a :href="href" class="usa-identifier__required-link usa-link">
              {{ t(key) }}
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
          {{ t("footer.usagov") }}
        </div>
        <a href="https://www.usa.gov/" class="usa-link">{{
          t("footer.usagovLink")
        }}</a>
      </div>
    </section>
  </footer>
</template>
