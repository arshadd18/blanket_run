import { User } from "./user.model.js";
import { Bundle } from "./bundle.model.js";
import { Need } from "./need.model.js";
import { Claim } from "./claim.model.js";
import { StockMovement } from "./stockMovement.model.js";
import { Notification } from "./notification.model.js";
import { Connection } from "./connection.model.js";

export const allModels = [User, Bundle, Need, Claim, StockMovement, Notification, Connection];

export { User, Bundle, Need, Claim, StockMovement, Notification, Connection };
