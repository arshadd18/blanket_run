// OWNER: ML teammate
// TODO: 4 collection points, 6 shelters, 10 volunteers around one city area, with stock and needs.
// Use fixed ids (prov_1, shel_1, vol_1 ...) so locally you can call the API with  x-dev-user: vol_1:volunteer
//
//   await User.create({ userId: "prov_1", role: "provider", name: "...", email: "...", lat, lng });
//   const bundle = new Bundle({ providerId: "prov_1", itemType: "blanket", category: "adult", total: 30, lat, lng });
//   const movement = new StockMovement({ bundleId: bundle.bundleId, to: "available", qty: 30, actorId: "prov_1", reason: "donation" });
//   await ddb.send(new TransactWriteCommand({ TransactItems: [await bundle.toTxPut(), await movement.toTxPut()] }));
//   await Need.create({ shelterId: "shel_1", itemType: "blanket", category: "adult", qtyNeeded: 20, urgency: "URGENT", lat, lng });
import { User, Bundle, Need, StockMovement } from "../src/models/index.js";
import { ddb, TransactWriteCommand } from "../src/utils/ddb.js";

console.log("TODO: seed.js", [User, Bundle, Need, StockMovement, ddb, TransactWriteCommand].length);
