import tailwind from "@tailwindcss/postcss";
import cssSubjectBuckets from "./css-subject-buckets.mjs";

// Keep the bucket pass last. A second minifier can fold its guards into :is().
export default { plugins: [tailwind(), cssSubjectBuckets()] };
