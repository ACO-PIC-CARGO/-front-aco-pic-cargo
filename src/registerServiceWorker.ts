import { registerServiceWorker } from "@/utils/swUpdate";

if (import.meta.env.MODE === "production") {
  window.addEventListener("load", () => registerServiceWorker(`${import.meta.env.BASE_URL}service-worker.js`));
}
