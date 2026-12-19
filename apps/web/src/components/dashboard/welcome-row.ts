import { actionClass } from "@/components/ui/action-tone";

// Setup status, optional actions and their descriptions share a single text column.
export const welcomeRow = "grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 py-2";
export const welcomeAction = `${welcomeRow} w-full cursor-pointer items-center rounded-md text-left font-semibold hover:bg-foreground/5 focus-visible:outline-offset-2`;
export const welcomeStepButton = actionClass({ variant: "primary", size: "sm" }, "mt-2");
