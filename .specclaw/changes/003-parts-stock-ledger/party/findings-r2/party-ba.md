### [WARN] party-ba — "qty_in_stock equals the sum of the ledger" is the key invariant, but the proposal never says where the opening balance comes from
**Quotes:**
> After this, every
> change to stock is a ledger row, and `qty_in_stock` equals the sum of the
> ledger for that part. A pgTAP test asserts that invariant.
> create and edit with the FR-PRT-01 fields.
**Problem:** The invariant holds only if every part's starting quantity is itself a ledger row. The proposal does not say whether seeded or newly created parts have an opening `in` movement. It also does not say whether the part create/edit form can set `qty_in_stock` directly (FR-PRT-01 is cited but not spelled out). If the form can, the form writes stock outside the ledger and breaks D1's claim. If the seed has stock but no ledger rows, the pgTAP test fails on day one, or it gets weakened to pass. The criterion is only falsifiable once the baseline is defined. Round 2: party-architect and party-security independently reached the same gap for existing live rows, which supports this finding.
**Fix:** State how initial stock enters the ledger (an opening movement at part creation and in the seed). State that `qty_in_stock` is not editable on the part form. Say what the invariant test is run against.
**Status:** upheld

### [WARN] party-ba — The `in` movement type carries two meanings, and the proposal builds on both
**Quotes:**
> **Stock in** (FR-PRT-02: date, quantity, cost, supplier)
> write the reversing movement (`in` for
> the old quantity, then `out` for the new one when it is an update)
> `fn_clear_low_stock`: restocking clears that alert.
**Problem:** `in` is used for a supplier receipt, which carries cost and supplier. It is also used for reversing a usage line that was edited or deleted. A reversal has no supplier or cost. The proposal does not say whether the two are distinguishable. Two readings give two builds. If reversals are plain `in` rows, the part ledger and usage history from FR-PRT-05 mix receipts with corrections. Any cost-of-stock-in reporting is wrong. A reversal also counts as "restocking" and may clear a low-stock alert. If reversals are a separate type, that is another enum change the proposal does not list. Round 2: party-architect and party-visionary both filed this from their own angles, so the ambiguity is real. My lens is that it changes what gets built.
**Fix:** Define whether a reversal is a distinct movement type or reference. Say what it means for the ledger view and for clearing the low-stock alert.
**Status:** upheld

### [WARN] party-ba — The justification for adding `other_parts_cost` is an unsourced claim about garage behaviour
**Quotes:**
> External garages often bill parts that are not in the
> catalogue, so a new nullable column `other_parts_cost` holds that amount
> `maintenance_records.parts_cost` is
> stored separately from the sum of its `maintenance_parts` lines.
**Problem:** Gap 4 names the problem as drift between the typed value and the lines. D4 then adds a new data-model column on the strength of "often", with no count or source. The proposal also never considers that the hand-typed `parts_cost` may exist for non-catalogue parts. If so, the "drift" is the field working as designed. The fix would then be a sibling field, not computing the total. The frequency of this case decides whether D4 is needed at all. Round 2: party-po reached the same unsourced-"often" point from the cost side.
**Fix:** Cite where the non-catalogue-parts case comes from (BRD clause or a real invoice). Otherwise drop `other_parts_cost` from D4 and treat it as an open question.
**Status:** upheld

### [WARN] party-ba — The AC-10 closure depends on an asserted system state, and the proposal states no acceptance criteria for its main claims
**Quotes:**
> A vehicle created by the e2e test is in exactly that state
> until the next sweep, so no special seed row is needed.
> Each one
> lets `qty_in_stock` disagree with reality without anyone noticing:
**Problem:** "Exactly that state" is asserted. The proposal does not say that vehicle creation leaves `alerts_computed_at` null, or that nothing else computes it before the test reads the header. A sweep or trigger firing between create and assert makes the test pass vacuously or flake. 002's AC-10 was left open because no such vehicle existed. The same unverified assumption is carried forward as the closure. Separately, the proposal names five gaps and a "without anyone noticing" harm. It gives no observable criterion for any of them except the one pgTAP invariant. Gaps 3, 4 and 5 have no stated failure observation, such as "editing a line then deleting the record returns stock to X". Round 2: party-security's finding that the invariant test is self-graded reinforces the missing-criteria half. The expected-number tests it proposes are the kind of falsifiable criteria this finding asks for.
**Fix:** State that creation leaves `alerts_computed_at` null, and make the test assert the null in the database before it checks the header. List one falsifiable observation per gap.
**Status:** upheld

### [NOTE] party-ba — Open question 3 mixes two forms, and the harm of the five gaps is inferred from schema reading, not observed
**Quotes:**
> Should the stocktake form
> warn when someone books usage of a part with zero stock
> Reading the schema closely shows **five gaps in the stock ledger**.
**Problem:** A stocktake form records counted quantities. Booking usage happens in the maintenance form. The question asks about a warning on the wrong form, so it is unclear which screen gets built. Separately, all five gaps come from reading the schema. The proposal reports no instance of actual stock drift on the demo project. The gaps are plausible by construction, but the premise is "could drift", not "has drifted". Round 2: party-po also noticed the wrong-form issue, and nobody disputes it.
**Fix:** Say which form carries the zero-stock warning. Label the gaps as latent defects found by inspection.
**Status:** upheld
