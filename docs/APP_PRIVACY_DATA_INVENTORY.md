# App Privacy Data Inventory

Updated 2026-12-25 for HomeyPaw 1.5.1 (18). This inventory describes repository behavior. Check the live App Store Connect questionnaire before submission.

## Family Plus

RevenueCat is used only when the guarded billing flow is enabled. Declare Purchases → Purchase History, linked to identity, for **App Functionality and Analytics**, not Tracking. RevenueCat's Customer History, subscription charts and reports require the Analytics purpose even though no general behavioral analytics SDK was added. Account UUIDs are RevenueCat App User IDs (Identifiers → User ID); reflect their use in subscription verification and reporting without implying Profile names or emails are sent as RevenueCat customer attributes. Subscription/product/transaction identifiers, access status and expiry/renewal facts verify Family access, restore purchases, prevent duplicate claims and support subscription reporting. Apple handles payment details; HomeyPaw does not collect card or bank details. This corrects the earlier functionality-only purchase disclosure using [RevenueCat's current App Privacy guidance](https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy). No advertising or cross-app tracking has been added. Manually reconcile the live questionnaire and publish the website policies before submission.

## Overall Answers

- Data collected: Yes
- Data used to track users: No
- Tracking domains: None
- Third-party advertising: None
- Third-party analytics: RevenueCat purchase/subscription reporting; no general behavioral or advertising analytics SDK
- Data broker sharing: None

## Data Types to Declare

| App Store category                     | HomeyPaw data                                                                                                                                                          | Linked to identity | Tracking | Purpose                                                                        |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------- | ------------------------------------------------------------------------------ |
| Contact Info → Email Address           | Supabase account email                                                                                                                                                 | Yes                | No       | App Functionality                                                              |
| Identifiers → User ID                  | Supabase account UUID (also the RevenueCat App User ID); profile display name is used within HomeyPaw, not sent as a RevenueCat customer attribute                     | Yes                | No       | App Functionality; Analytics for the UUID in RevenueCat subscription reporting |
| Purchases → Purchase History           | Products, store transaction/subscription identifiers, purchase/renewal/expiry/refund status and verified Family access                                                 | Yes                | No       | App Functionality; Analytics (RevenueCat subscription reporting)               |
| Identifiers → Device ID                | App installation ID and Expo push token linked to the signed-in account, platform/app version and push capabilities for family activity, journal interactions and Chat | Yes                | No       | App Functionality                                                              |
| User Content → Photos or Videos        | Profile/Pet avatars, journal photos, selected journal videos (including their existing audio), and video thumbnails                                                    | Yes                | No       | App Functionality                                                              |
| User Content → Emails or Text Messages | Private Family Chat messages                                                                                                                                           | Yes                | No       | App Functionality                                                              |
| User Content → Other User Content      | Pet profiles, journal text and comments, manually entered location name, family membership/invites, care/health records, care tasks, schedules, and completions        | Yes                | No       | App Functionality                                                              |
| Usage Data → Product Interaction       | Journal likes, comment actions, first views, interaction notification IDs and read status, Chat read cursors                                                           | Yes                | No       | App Functionality                                                              |
| Other Data → Other Data Types          | Profile locale and IANA time-zone values stored with care records and tasks                                                                                            | Yes                | No       | App Functionality; Product Personalization                                     |

## Data Types Not Collected by the App

- Precise or coarse device location. A journal location is manually entered text.
- Contacts, microphone capture, human health/fitness data, sensitive information, card/bank details, browsing/search history, advertising data, or general interaction analytics. Purchases are covered by the Family Plus addition above. Pet health records are user-authored pet content, not HealthKit or human medical data. Camera capture is user-triggered and produces journal photos already declared as User Content. Selected videos can retain their existing audio; there is no in-app audio/video recording or microphone permission.
- Developer-operated diagnostics or crash analytics. Apple may provide platform diagnostics under Apple's own terms, but HomeyPaw has no diagnostics SDK.

## Processing and Sharing

- Supabase provides authentication, database, private object storage, and server functions as a service processor.
- RevenueCat processes stable account UUIDs and store purchase facts for verification and purchase/subscription analysis. Its SDK is not given private Journal, Photo, Video or Chat content. This purchase analysis does not change the functionality-only purpose of Journal read receipts or Chat unread state.
- Data is linked to the signed-in account because identity is required to provide private family access.
- Family content is shared only with currently authorized members, according to canonical `family_members` roles. Journal access can include Owner, Member and Viewer; Chat and Chat Push are limited to Owner and Member. Pets and their Journal content belong to a Family; Chat belongs directly to the Family and does not change when switching Pets.
- Invite codes expire, are capacity limited, and are stored by hash rather than plaintext.
- Push installation IDs and tokens deliver Journal, Care, Health, Reminder and Family Chat notifications through Expo Push Service and platform notification services (APNs on iOS). Chat requires the new client's explicit capability registration; existing 1.2.0 devices remain ineligible. Notification data includes routing IDs; Chat copy can include the sender's display name but never the message body. Recipients are revalidated against current membership, the sender is excluded, and stale events expire. This is App Functionality, not tracking or advertising.
- Private Chat text is stored in PostgreSQL and shared only with authorized Owner/Member users in the corresponding Family.
- Journal videos and thumbnails use private Storage and authorized signed URLs, like journal photos. Selection, processing, upload, playback and user-requested Save to Photos do not create public media or a public feed.
- Journal comments are family-visible user content. Removing membership clears likes and masks historical commenters, even after rejoining. The internal account link may persist until account deletion. Deleting a comment clears its text and leaves a deduplication record until entry deletion.
- Other authorized family members receive separate notices about likes, comments and replies. Push delivery requires an eligible Owner or Member device. The inbox shows 90 days. Older records are purged on a new notice for that recipient. The preview is read from the comment. Push alerts contain generic text and a notification ID. Separate delivery records do not inherit the inbox display limit.
- Journal read receipts record a member's first intentional Post Detail or photo/video viewer opening. Passive Feed visibility, thumbnails, preloading and photo swipes do not record additional views. The author is skipped; repeated openings preserve `first_read_at`. Authorized members can see current readers' existing profile name/avatar and first-view time. Counts reflect distinct eligible readers. There is no repeat-view counter, dwell time, per-media analytics, receipt Realtime or receipt Push.
- Journal receipt rows are deleted with the Post. Account deletion removes the reader account link; removed/former/deleted users are excluded from the visible reader count/list. Shared family history can remain with its author/sender account link removed, following the existing account lifecycle.
- HomeyPaw does not sell data, use it for advertising, or combine it across companies for tracking.
- Users can delete their account in the app. The deletion flow removes data according to the published policy and in-app confirmation.

## Support Email Caveat

The app opens the user's external mail composer only after the user taps Support. A one-off support email is user-initiated and optional. If the operator later retains, profiles, or systematically analyzes support correspondence, declare `User Content → Customer Support` as linked to the user for App Functionality before submission.

## Final Confirmation Before Submission

- Manually reconcile the live ASC questionnaire with this inventory. In particular, verify `Photos or Videos` covers Journal Video, `Emails or Text Messages` covers private Chat, and `Product Interaction` covers Journal first views, likes, comment actions, inbox and Chat read state, linked to identity for App Functionality without tracking or Analytics use. These categories follow [Apple's App Privacy definitions](https://developer.apple.com/app-store/app-privacy-details/); a functionality-only purpose does not remove the disclosure requirement.
- Confirm treatment of audio already embedded in selected videos; the app does not separately record audio or request the microphone.
- Recheck the shipped dependency tree for any newly added analytics, crash, advertising, or attribution SDK.
- Recheck production permissions and network destinations against this inventory.
- Confirm in the live questionnaire whether Apple expects locale and time-zone values under `Other Data Types`; keep the conservative declaration unless Apple Support provides a narrower classification.
- Apple/TestFlight diagnostics collected only by Apple are not developer-collected by code. Reconfirm whether the release operator separately exports or retains crash reports before answering the live Diagnostics questions.
- Publish the updated bilingual privacy policy before enabling family-wide interaction notices. Reconcile Other User Content for comments and both identifier categories for membership and push delivery. Local edits do not publish the site or change App Store Connect.
