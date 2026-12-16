# Product variations and categories

Apply `db/product-variations.sql` once before deploying the updated frontend and checkout API. It adds a JSON array of variants to existing products and a persistent, admin-only category list. Existing products retain their original price and stock until variants are added.

In the owner dashboard add a category independently or during product editing. Add a variation for each sellable combination, for example Black / Medium; enter its price and available stock. Variation IDs are stable on edits, and removing a variation removes it from future purchases. Products with variations use the lowest option price and sum of option stock for display; the customer must select an option. Checkout uses the variant ID, current server-side price and stock and includes the selected label in payment metadata. Existing manual stock review and fulfilment remain unchanged (stock is not automatically decremented).

Run `node tests/variations.test.cjs` for the catalogue/checkout consistency tests. Test a hidden product in the admin, then publish temporarily and check each option on the storefront if appropriate. Do not use a real payment to test.
