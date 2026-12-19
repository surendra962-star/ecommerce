import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import { db } from "./database.mjs";

const publishedProducts = db.prepare("SELECT COUNT(*) AS count FROM products WHERE publication_status = 'published'").get().count;
console.log(`Friend’s Bakery has ${publishedProducts} published products. Add real menu items, prices, and stock from the admin dashboard; no sample prices were assumed.`);
db.close();
