// Route-per-step wizard navigation. The global guard enforces the wizard
// invariant -- you may not occupy a step beyond the first invalid one --
// against browser back/forward, hand-edited URLs, and reloads alike.

import {
  createRouter,
  createWebHashHistory,
  type RouterHistory,
} from "vue-router";

import Confirmation from "./components/Confirmation.vue";
import StepDetails from "./components/steps/StepDetails.vue";
import StepOrganization from "./components/steps/StepOrganization.vue";
import StepReview from "./components/steps/StepReview.vue";
import StepServices from "./components/steps/StepServices.vue";
import StepStart from "./components/steps/StepStart.vue";
import { furthestValidStep, receipt } from "./lib/enrollment";

export const STEPS = [
  {
    path: "/start",
    name: "start",
    labelKey: "steps.start",
    component: StepStart,
  },
  {
    path: "/organization",
    name: "organization",
    labelKey: "steps.organization",
    component: StepOrganization,
  },
  {
    path: "/services",
    name: "services",
    labelKey: "steps.services",
    component: StepServices,
  },
  {
    path: "/details",
    name: "details",
    labelKey: "steps.details",
    component: StepDetails,
  },
  {
    path: "/review",
    name: "review",
    labelKey: "steps.review",
    component: StepReview,
  },
] as const;

export function createAppRouter(
  history: RouterHistory = createWebHashHistory(),
) {
  const router = createRouter({
    history,
    routes: [
      ...STEPS.map((s, i) => ({
        path: s.path,
        name: s.name,
        component: s.component,
        meta: { step: i },
      })),
      {
        path: "/submitted",
        name: "submitted",
        component: Confirmation,
        meta: {},
      },
      { path: "/:pathMatch(.*)*", redirect: "/start" },
    ],
  });

  router.beforeEach((to) => {
    if (to.name === "submitted")
      return receipt.value ? true : { name: "start" };
    const target = to.meta.step as number | undefined;
    if (target === undefined) return true;
    const max = furthestValidStep();
    return target > max ? { name: STEPS[max].name } : true;
  });

  return router;
}
