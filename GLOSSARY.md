# Fooder

Fooder helps a **Diner** choose what to eat when they do not know what they want, starting with **Shops** around the **Eating Area**.

## Language

**Diner**:
A person using Fooder to choose a **Menu Listing**.
_Avoid_: User, customer, player

**Contributor**:
A person who submits a **Shop** and a **Menu Listing** through the collection form.
_Avoid_: User, reporter, admin

**Admin**:
The person who unlocks `/admin` with the shared password to decide **Approval** and to correct a **Shop** location, hours, landmark, or order link.
_Avoid_: Maintainer, moderator, user

**Maintainer**:
The person who reviews the **Eating Area** polygon and runs a manual OSM import with the import secret.
_Avoid_: Admin, operator

**Eating Area**:
The home map Fooder imports from OpenStreetMap: Chiang Mai University campus, the gates immediately around it, the sois behind campus, and Nimman. A **Contributor** may still submit a **Shop** outside this area.
_Avoid_: CMU, near university, around campus, in มช

**Food Court**:
A named eating place that contains several stall **Shops**. The **Food Court** is not itself a **Shop**.
_Avoid_: Canteen, food center, โรงอาหาร as a shop

**Shop**:
A food or drink vendor that a **Diner** can get food from, of one **Shop Kind**. A stall inside a **Food Court** is its own **Shop**. A cafe is a **Shop**.
_Avoid_: Restaurant, stall, place, vendor

**Shop Kind**:
The kind of **Shop**: storefront, cart, or delivery-only. A storefront has a location and opening hours. A stall storefront uses its **Food Court** location plus a stall landmark. A cart has a map location and a landmark. A delivery-only **Shop** has a shop link that opens a place to order from that **Shop**.
_Avoid_: Shop type, category

**Menu Listing**:
One dish offered by one **Shop**. The same dish name at two **Shops** is two **Menu Listings**. Until later curation, each approved **Submission** is its own **Menu Listing** and its own swipe card.
_Avoid_: Menu, dish, food, item, card

**Submission**:
One **Contributor** report of a dish at a **Shop**, including its photo. Several **Submissions** may describe the same **Shop** and the same dish; Fooder keeps all of them. A **Submission** stays hidden from **Diners** until **Approval**.
_Avoid_: Entry, post, form data

**Approval**:
A human decision that a **Submission** may be shown to **Diners**. An approved **Submission** can later be hidden. A rejected **Submission** can be restored to pending. A hidden **Submission** can be restored to approved.
_Avoid_: Review, moderation, publish

**Round**:
One **Diner** attempt, from swiping through **Battle** to a winning **Menu Listing**. A **Round** stays on that device across refresh until the **Diner** starts a new **Round**.
_Avoid_: Session, game, turn

**Like**:
A **Diner** accepting a **Menu Listing** during swipe so it can enter **Battle**.
_Avoid_: Match, save, favorite

**Skip**:
A **Diner** passing a **Menu Listing** for this **Round** only. A skipped **Menu Listing** may appear again in a later **Round**.
_Avoid_: Dislike, reject, nope

**Battle**:
Pairwise choice among liked **Menu Listings** until one **Menu Listing** remains. Pairs are random; an unpaired **Menu Listing** advances.
_Avoid_: Tournament, uwufufu, versus
