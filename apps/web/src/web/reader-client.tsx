import "@/instrumentation-client";
import "@/app/globals.css";
import "@/app/themes/materials.css";
import "@/app/themes/site.css";
import { hydrateRoot } from "react-dom/client";
import { Reader, readerData } from "./reader";

hydrateRoot(document.getElementById("root")!, <Reader initial={readerData(document)} />);
