const express = require("express");
const path = require("path");

const app = express();

app.use(express.static(
    path.join(__dirname, "public")
));

app.use("/vendor", express.static(
    path.join(
        __dirname,
        "node_modules/socket.io-client/dist"
    )
));

app.listen(3000, () => {
    console.log("Client sur http://localhost:3000");
});