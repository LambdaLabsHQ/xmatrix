import "@/instrumentation-client";
import "@/app/globals.css";
import "@/app/themes/materials.css";
import "@/app/themes/site.css";
import { createRoot } from "react-dom/client";
import Application from "./application";
import { mobilePlatform } from "@/lib/mobile-power";
import { markStartup } from "@/lib/startup-timing";

markStartup("entry");
if (mobilePlatform()) document.documentElement.setAttribute("data-mobile-power", "");

createRoot(document.getElementById("root")!).render(<Application />);
