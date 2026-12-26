# xMatrix on the Chrome Web Store

Use the MadeByRobot, LLC publisher and [item kaickfjmldmlelnfijaahialjpnebnak](https://chromewebstore.google.com/detail/kaickfjmldmlelnfijaahialjpnebnak). This folder contains the English dashboard materials. The stable Web release uploads the extension separately. Chrome reads the title and summary from the uploaded package's `name` and `description`.

## Store listing

Wait for an active review to finish. Coordinate with the release owner before editing a draft. If the draft has unrelated changes or a different package, leave it in place and check with the owner.

1. Paste [description.txt](description.txt) into **Description**.
2. Replace the old gallery, including the sign-in code image, with the four 1280 × 800 screenshots in this order. They show the packaged UI in Chromium with fictional pages and demonstration data.

   | File | What it shows |
   | --- | --- |
   | [screenshot-1-inline-ask.png](screenshot-1-inline-ask.png) | Follow up beside a selected passage |
   | [screenshot-2-sidepanel.png](screenshot-2-sidepanel.png) | Read the answer alongside the source and a linked quote |
   | [screenshot-3-multitab.png](screenshot-3-multitab.png) | Choose a conversation from another tab under **Ask in** |
   | [screenshot-4-compare.png](screenshot-4-compare.png) | Compare passages with both tabs connected |

3. Set **Small promo tile** to [promo-small-440x280.png](promo-small-440x280.png) and **Marquee promo tile** to [promo-marquee-1400x560.png](promo-marquee-1400x560.png). Keep the matching 128 × 128 wood icon.
4. Check the remaining fields and the privacy disclosures below. Preview, save and submit the listing changes together. After approval, verify the public listing, gallery order and links.

| Field | Value |
| --- | --- |
| Category | Workflow & Planning |
| Language | English |
| Official site | xmatrix.page |
| Homepage | https://xmatrix.page |
| Support | https://xmatrix.page/docs |
| Privacy policy | https://xmatrix.page/privacy |
| Distribution | Public, all regions |

## Privacy practices

### Single purpose

Help people work with their team and AI agents on passages from the web in one live document beside the pages they choose.

### Permission justifications

| Permission | Justification |
| --- | --- |
| `sidePanel` | Displays the live document and its sources alongside the current tab. Approval prompts and secret requests stay in the side panel. |
| `activeTab` | Gives temporary access to the tab the user invokes xMatrix on so the extension can identify the page, read a selection and answer page requests in that conversation. |
| `scripting` | Runs packaged code to capture a selection, show the inline document and read the accessible content of pages connected to the conversation or approved for an agent. Registers the selection shortcut when enabled. |
| `contextMenus` | Lets the user ask about selected text or the current page from Chrome’s right-click menu. |
| `storage` | Keeps the sign-in session, settings, tab associations and pending selections on this device. The local outbox removes saved blocks on confirmation and expires pending writes after 10 minutes. A brief failure notice stays for up to 24 hours unless dismissed. |
| `alarms` | Wakes the extension’s service worker to retry pending writes and expire undelivered items in the local outbox if the page closes or the network is slow. |
| Required host `https://xmatrix-hub.xmatrix.sh/*` | Connects to the xMatrix Hub to authenticate, synchronize documents and save new blocks, including retries after a tab closes. |
| Optional hosts `https://*/*`, `http://*/*` | Allows the optional inline card to appear on selection across websites. Selecting text alone keeps it local. Access also lets the extension read accessible content when an agent requests a page connected to its conversation or the user approves a different tab. |

### Remote code

No. The package includes the document UI and all executable code. The content security policy restricts scripts to the extension.

### Data usage

- **Personally identifiable information** includes the account name and email for the signed-in user.
- **Authentication information** includes the user's session credentials.
- **Website content** includes passages saved with questions, source links, and the title and address attached by default to new blocks. An agent can request accessible content from a connected page, including visible form values. Reading another open tab requires approval in the side panel. The page snapshot goes to the requesting agent. xMatrix does not store the snapshot. Saved quotations remain part of the document.

Confirm the certifications against the privacy policy. Data is never sold, used or transferred for unrelated purposes, or used for creditworthiness or lending decisions.
