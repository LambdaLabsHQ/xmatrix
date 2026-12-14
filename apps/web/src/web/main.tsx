import "@/instrumentation-client";
import "@/app/globals.css";
import "@/app/themes/materials.css";
import "@/app/themes/site.css";
import { createRoot } from "react-dom/client";
import SiteFrame from "@/components/site-document";
import Application from "./application";

createRoot(document.getElementById("root")!).render(<SiteFrame><Application /></SiteFrame>);
