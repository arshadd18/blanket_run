import { app } from "./app.js";
import { PORT, TABLE_PREFIX, DDB_ENDPOINT } from "./constants.js";

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT} (tables: ${TABLE_PREFIX}-*, db: ${DDB_ENDPOINT || "AWS"})`);
});
