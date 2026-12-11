# StyleLoft owner-managed checkout setup

Production admin: https://www.styleloft.co.za/admin.html → Payment settings or Courier settings.

1. Log in as the existing owner. Generate fresh Paystack test and live secret keys in the merchant dashboard; rotate any previously shared key. Public keys are optional for the hosted redirect integration.
2. Enter the Paystack keys under Payment settings and save. Open Courier settings separately and enter the Courier Guy API access token/provider identifier, collection company/address/type, packaging, optional service-level code and actual packed parcel dimensions. Save courier settings separately. A blank service-level code uses the cheapest available rate. Saving intentionally disables public checkout.
3. Test the Paystack test key, then start and verify the R10 sandbox transaction using official test payment details. No real charge or store order is created.
4. Test the live key (read-only provider request). Use a real sample delivery address to test the Courier Guy quote; review the account-specific rate, actual parcel size, and multiple product combinations.
5. Confirm the merchant is approved, delivery and fulfilment arrangements are reviewed, and enable live checkout. The server retests live Paystack access and a delivery quote before enabling. Public checkout only uses the live key and never accepts a browser-supplied price. Disabling keeps enquiry checkout available.
6. Verify a controlled real checkout with the merchant. Successful payment is verified with Paystack on the server. Merchant must reconcile paid orders with the Paystack dashboard before dispatch.

Settings are encrypted with AES-256-GCM in private Supabase storage. The server-only Vercel configuration token is required both for access and key derivation; preserve it securely, do not rotate without migrating existing encrypted data. Only authenticated StyleLoft admins may use the settings API. Stored secret keys are not returned to the browser. The old Vercel PAYSTACK_SECRET_KEY and STYLELOFT_ENABLE_CHECKOUT variables are not used by the new checkout configuration. No secret belongs in GitHub.

Current limitations: one packed parcel per order, rate quotation only (not waybill booking), manual stock/fulfilment and reconciliation. Automated webhook processing, persistent order management, inventory reservation, and PayFast are not implemented. A changed live merchant account may prevent verification of prior references; reconcile outstanding transactions before changing keys. A successful connection test does not prove settlement or actual live payment success.

Paystack: https://paystack.com/docs/api/authentication/

## Product image galleries

The product editor supports up to 10 photos per product. Select multiple files or add HTTPS image URLs, choose the main photo, reorder and remove photos, then save. Existing main photos remain in the gallery. The storefront product detail dialog displays thumbnails and previous/next controls. The database enforces the ten-photo limit.
