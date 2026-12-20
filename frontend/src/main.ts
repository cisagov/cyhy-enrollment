import { createApp } from "vue";
import "./styles/uswds.scss";
import "./style.css";
import App from "./App.vue";
import { applyLocaleToDocument, i18n } from "./i18n";
import { bindDraftStorage } from "./lib/enrollment";
import { isProduction } from "./lib/runtimeEnv";
import { createAppRouter } from "./router";

// Hydrate before the router's first navigation so the step-validity
// guard sees the restored draft, not an empty one.
bindDraftStorage(sessionStorage);
applyLocaleToDocument();
if (!isProduction) document.title = `[TEST] ${document.title}`;
createApp(App).use(i18n).use(createAppRouter()).mount("#app");
