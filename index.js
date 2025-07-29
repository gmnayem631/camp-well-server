const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.au1728f.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();

    const db = client.db("campWellDB");
    const usersCollection = db.collection("users");
    const participantsCollection = db.collection("participants");
    const campsCollection = db.collection("camps");

    console.log("Connected to MongoDB");

    // custom middleware
    // const verifyFirebaseToken = async (req, res, next) => {
    //   console.log("headers in middleware", req.headers);
    // };

    // all users api
    app.post("/users", async (req, res) => {
      const user = req.body;

      const existingUser = await usersCollection.findOne({ email: user.email });
      if (existingUser) {
        return res.status(409).send({ message: "User already exists" });
      }

      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    // get user api
    app.get("/users", async (req, res) => {
      try {
        const users = await usersCollection.find().toArray();
        res.send(users);
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch users" });
      }
    });

    // add a camp api
    app.post("/camps", async (req, res) => {
      const newCamp = req.body;
      const result = await campsCollection.insertOne(newCamp);
      res.send(result);
    });

    // Get organizer profile by email api
    app.get("/organizer/profile", async (req, res) => {
      const email = req.query.email;
      const user = await usersCollection.findOne({ email });

      if (!user) {
        return res.status(404).send({ message: "User not found" });
      }

      res.send(user);
    });

    // the available camps api
    app.get("/camps", async (req, res) => {
      try {
        const search = req.query.search || "";
        const sortBy = req.query.sortBy || "";

        const query = {
          $or: [
            { name: { $regex: search, $options: "i" } },
            { location: { $regex: search, $options: "i" } },
            { healthcareProfessional: { $regex: search, $options: "i" } },
          ],
        };

        let sortQuery = {};
        if (sortBy === "registered") sortQuery.participantCount = -1;
        else if (sortBy === "fees") sortQuery.fees = 1;
        else if (sortBy === "name") sortQuery.name = 1;

        const camps = await campsCollection
          .find(query)
          .sort(sortQuery)
          .toArray();
        res.send(camps);
      } catch (error) {
        console.error("Error fetching camps:", error);
        res.status(500).send({ message: "Failed to fetch camps" });
      }
    });

    // register participant
    app.post("/participants", async (req, res) => {
      const participant = req.body;

      if (!participant?.participantEmail) {
        return res.status(400).send({ message: "Missing required fields" });
      }

      try {
        const result = await participantsCollection.insertOne(participant);

        // Optional: Increment participantCount in camp
        await campsCollection.updateOne(
          { _id: new ObjectId(participant.campId) },
          { $inc: { participantCount: 1 } }
        );

        res.send(result);
      } catch (error) {
        console.error("Failed to register participant:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    // camps api for CampDetails page
    app.get("/camps/:id", async (req, res) => {
      const id = req.params.id;
      try {
        const camp = await campsCollection.findOne({ _id: new ObjectId(id) });
        if (!camp) return res.status(404).send({ message: "Not Found" });
        res.send(camp);
      } catch (error) {
        console.error("Error fetching camp by ID:", error);
        res.status(500).send({ message: "Internal Server Error" });
      }
    });

    // manage camps api
    app.get("/organizer-camps", async (req, res) => {
      const email = req.query.email;
      const camps = await campsCollection
        .find({ organizerEmail: email })
        .toArray();
      res.send(camps);
    });

    // delete camp api
    app.delete("/delete-camp/:campId", async (req, res) => {
      const campId = req.params.campId;
      const result = await campsCollection.deleteOne({
        _id: new ObjectId(campId),
      });
      res.send(result);
    });

    // update camp api
    app.patch("/update-camp/:id", async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;

      try {
        const result = await campsCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: updatedData }
        );

        if (result.modifiedCount > 0) {
          return res.send({ success: true });
        } else {
          return res
            .status(404)
            .send({ message: "Camp not found or not modified" });
        }
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Update failed" });
      }
    });

    app.get("/update-camp/:id", async (req, res) => {
      const { id } = req.params;
      try {
        const camp = await campsCollection.findOne({ _id: new ObjectId(id) });

        if (!camp) {
          return res.status(404).send({ message: "Camp not found" });
        }

        res.send(camp);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Server error" });
      }
    });

    app.get("/users/role/:email", async (req, res) => {
      const email = req.params.email;
      const user = await usersCollection.findOne({ email });

      if (user) {
        res.send({ role: user.role });
      } else {
        res.status(404).send({ message: "User not found" });
      }
    });

    app.get("/users/:email", async (req, res) => {
      const email = req.params.email;
      const user = await usersCollection.findOne({ email });
      res.send(user || {});
    });

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

// Routes
app.get("/", (req, res) => {
  res.send("Server is running!");
});

// Start server
app.listen(port, () => {
  console.log(`Server is listening on port ${port}`);
});
