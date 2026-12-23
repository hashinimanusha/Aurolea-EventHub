# Aurolea EventHub

**Version:** 4.0.0  
**Project type:** University MongoDB assignment  
**Institution:** University of Vocational Technology (UoVT)  
**Technology:** HTML, CSS, JavaScript, Node.js, Express.js and MongoDB

## 1. Project overview

Aurolea EventHub is a web-based event booking system that allows customers to discover events, create member accounts, reserve tickets and manage their bookings. Administrators can manage events, ticket categories, customers, bookings, payments and reports.

The project demonstrates the practical integration of a frontend application with REST APIs and a NoSQL database. All payments are simulated for academic purposes; the system does not collect real card details or process real money.

### Main features

**Customers**
- Browse and search events by name, category or location.
- View event details, posters, ticket prices and availability.
- Register, sign in and edit their member profile.
- Select ticket categories and reserve up to ten tickets per booking.
- View digital QR tickets, download PDF tickets and cancel bookings.

**Administrators**
- Create, view, update and archive events.
- Upload an individual PNG, JPEG or WebP poster (maximum 600 KB).
- Configure one to eight ticket categories with independent prices and capacities.
- Manage bookings and view customer, payment and ticket records.
- View revenue reports, booking statistics and event occupancy.
- Export booking records to an Excel-compatible CSV file.

## 2. Technologies and requirements

| Technology / tool | Purpose |
|---|---|
| Node.js 20 or newer | Backend JavaScript runtime |
| npm | Dependency installation |
| Express.js | Web server and REST API development |
| MongoDB Community Server | NoSQL database |
| MongoDB Node.js driver | Application-to-database communication |
| MongoDB Shell (mongosh) | Database commands and verification |
| MongoDB Compass (optional) | Graphical database administration |
| Visual Studio Code | Source code editing |
| HTML, CSS and JavaScript | Frontend interface |
| dotenv | Environment configuration |
| bcryptjs and jsonwebtoken | Password hashing and authentication |
| qrcode | Digital ticket QR code generation |

A writable MongoDB replica set is required because booking and cancellation operations use multi-document transactions. The instructions below use Windows PowerShell, replica set `rs0` and port `27018`, matching the assignment's existing database.

## 3. Project structure

```text
AuroleaEventHub/
|-- public/
|   |-- assets/
|   |   |-- aurolea-logo.png
|   |   `-- event-scenes.png
|   |-- index.html
|   |-- style.css
|   |-- app.js
|   |-- inventory.js
|   `-- ticket-pdf.js
|-- tests/
|   |-- frontend.test.cjs
|   `-- v4.test.cjs
|-- db.js
|-- server.js
|-- setup.js
|-- package.json
|-- .env.example
|-- .gitignore
`-- README.md
```

The local `.env` file is created during installation. The `node_modules/` folder is created by npm. If the optional snowfall customization has been added, `public/snow.js` and the related CSS and script tag are also present.

## 4. Installation and setup

### Step 1 - Open the project

Extract the source code ZIP and open the extracted project folder in Visual Studio Code. Open **Terminal > New Terminal**. The terminal must be in the folder containing `package.json`.

Verify the installed tools:

```powershell
node -v
npm -v
mongosh --version
```

### Step 2 - Install dependencies

```powershell
npm install
npm list mongodb
```

The MongoDB Node.js driver is already listed in `package.json`. Running `npm install` installs it together with the other required packages.

### Step 3 - Ensure MongoDB is running

**For an existing database:** Start the existing MongoDB replica set using its original configuration and data directory. Do not initialize a new replica set or create a new data directory just to restart an existing project.

Test the connection in the PowerShell terminal:

```powershell
mongosh --port 27018
```

Inside mongosh, verify the replica set:

```javascript
rs.status()
db.hello().isWritablePrimary
```

A writable primary should return `true`.

**For a completely new local installation only:** If MongoDB Server and mongosh are installed and available on PATH, and no existing replica set is using port 27018, create a new dedicated data directory and start a local MongoDB process in a separate PowerShell terminal:

```powershell
New-Item -ItemType Directory -Path C:\MongoDBData\AuroleaEventHub-rs0
mongod --dbpath "C:\MongoDBData\AuroleaEventHub-rs0" --port 27018 --replSet rs0 --bind_ip localhost
```

Keep that terminal open. In another terminal, connect directly to the new instance:

```powershell
mongosh "mongodb://localhost:27018/?directConnection=true"
```

Run the following inside mongosh only once, for a new replica set:

```javascript
rs.initiate({
    _id: "rs0",
    members: [{ _id: 0, host: "localhost:27018" }]
})
```

Wait for primary election and check `db.hello().isWritablePrimary`. Do not proceed until it returns `true`. If port 27018 is already in use, verify the existing service and configuration instead of starting another process on the same port.

### Step 4 - Configure the environment

If `.env` is missing, create it in the project root:

```powershell
Copy-Item .env.example .env
```

Generate a unique JWT secret for a fresh installation:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Open `.env` in VS Code and configure the following values. Replace the placeholders with your own generated secret and a strong administrator password of at least 12 characters. For an existing database, retain the previous working credentials.

```dotenv
MONGO_URI=mongodb://localhost:27018/?replicaSet=rs0
DB_NAME=EventBookingPro
PORT=3000
JWT_SECRET=YOUR_GENERATED_SECRET
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=YOUR_PRIVATE_ADMIN_PASSWORD
```

| Configuration | Explanation |
|---|---|
| `mongodb://` | MongoDB connection protocol |
| `localhost` | Database server host |
| `27018` | MongoDB port; change it only if your real server uses another port |
| `replicaSet=rs0` | Replica set identifier |
| `DB_NAME` | Database selected by the application |
| `PORT` | Web server port |
| `JWT_SECRET` | Private authentication signing key (at least 32 characters) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Initial administrator account settings |

The supplied local connection string does not contain a MongoDB username or password. If database authentication is enabled on another deployment, use its authorized credentials and connection configuration. The application administrator account is separate from a MongoDB database user.

### Step 5 - Initialize a fresh database

When setting up a new application database, run:

```powershell
npm run setup
```

This creates collections, schema validators, indexes, the confirmed bookings view, a configured administrator account and sample event records.

**Existing installation:** Skip this step if the database is already configured. Running setup can update existing collection validators and insert missing sample records. It does not reset the password of an already-existing administrator.

### Step 6 - Start the application

Return to the PowerShell terminal in the project folder:

```powershell
npm start
```

Expected output:

```text
> eventbooking-pro@4.0.0 start
> node server.js

Aurolea EventHub: http://localhost:3000
```

Open [http://localhost:3000](http://localhost:3000) in a browser. Leave the server running while using the website. Use Ctrl+C to stop Node.js.

## 5. Connecting the application

The frontend sends HTTP requests to the Express backend, which uses the MongoDB driver to read and write documents.

```mermaid
flowchart TD
    A[Customer or administrator] --> B[HTML CSS JavaScript frontend]
    B <-->|REST API and JSON| C[Node.js Express backend]
    C <-->|MongoDB driver| D[(EventBookingPro database)]
    D --- E[events]
    D --- F[user]
    D --- G[booking]
    D --- H[payment]
    D --- I[tickets]
```

The connection is configured in `db.js`. The following is the connection code from the supplied application:

```javascript
require('dotenv').config();
const { MongoClient } = require('mongodb');
const client = new MongoClient(
    process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/?replicaSet=rs0'
);
const db = client.db(process.env.DB_NAME || 'EventBookingPro');
module.exports = { client, db };
```

The environment variable overrides the fallback port. The server opens the connection using `await client.connect()` before it starts listening.

### Test the connection

Run in PowerShell, inside the project folder:

```powershell
node -e "const {client,db}=require('./db'); (async()=>{try{await client.connect(); console.log(await db.command({ping:1}));}finally{await client.close();}})().catch(console.error)"
```

A successful test returns an object containing `ok: 1`.

To inspect the actual database, connect with mongosh on port 27018 and run:

```javascript
use EventBookingPro
show collections
db.runCommand({ ping: 1 })
db.events.find({}, { event_name: 1, location: 1, price: 1, active: 1 })
```

## 6. MongoDB database design

| Collection | Purpose |
|---|---|
| `user` | Registered members and administrators |
| `events` | Event information, posters, ticket categories and stock |
| `booking` | Customer reservations, quantities, prices and status |
| `payment` | Simulated payments linked to bookings |
| `tickets` | Individual digital ticket references and validity |
| `confirmed_bookings` | Read-only view of confirmed bookings |

An event may include an embedded array of ticket categories. Each category has an ID, name, price, capacity and remaining availability. Existing single-price events remain compatible as Standard tickets. Booking and ticket documents reference the related event and booking IDs.

Schema validation and indexes are defined in `setup.js`. Booking creation uses one transaction to update event inventory and insert the booking, payment and ticket records. Cancellation restores the corresponding inventory and voids the simulated payment within a transaction.

## 7. CRUD operations and REST APIs

| Operation | HTTP method | Endpoint | MongoDB operation |
|---|---|---|---|
| Create event | POST | `/api/events` | `insertOne()` |
| Read events | GET | `/api/events` | `find()` |
| Update event | PUT | `/api/events/:id` | `updateOne()` |
| Archive event | DELETE | `/api/events/:id` | `updateOne()` |

The event write endpoints require administrator authentication. Archiving implements a logical (soft) delete by setting `active: false`; it deliberately does not permanently remove event documents or historical booking relationships.

For example, the frontend fetches events from the backend using an API helper built around JavaScript's Fetch API. This simplified example illustrates the same request and response:

```javascript
const response = await fetch('/api/events');
const events = await response.json();
```

The backend queries `events` with `{ active: true }`, sorts by date and returns JSON. The frontend builds the event cards from that response.

Other implemented endpoints include:

| Endpoint | Purpose |
|---|---|
| POST `/api/register` | Create a member |
| POST `/api/login` | Authenticate a user |
| GET / PUT `/api/profile` | View or update the authenticated profile |
| GET / POST `/api/bookings` | View or create reservations |
| DELETE `/api/bookings/:id` | Cancel a booking |
| GET `/api/tickets/:id/qr` | Get a valid ticket's QR code |
| GET `/api/tickets/:id/pdf` | Download a valid ticket PDF |
| GET `/api/admin/events` | View all events |
| GET `/api/admin/bookings` | Review bookings |
| GET `/api/admin/users` | View accounts |
| GET `/api/admin/stats` | View administration statistics |

## 8. Demonstrating the application

1. Open the website and sign in through **Admin login** using the administrator credentials configured during setup.
2. Select Events > Add event. Create a test event with a future date, venue, ticket category, capacity, description and optional poster.
3. Verify the new event in MongoDB Compass or mongosh (CREATE).
4. Open the website homepage or `http://localhost:3000/api/events` (READ).
5. Edit the event's location or ticket price and verify the document in Compass (UPDATE).
6. Archive that event and show `active: false` in MongoDB (logical DELETE).
7. Sign in as a member, select another active event and reserve tickets.
8. Verify the booking, payment, ticket and event inventory changes in MongoDB.
9. Download a ticket PDF and display the administration dashboard.

For the assignment report, capture genuine screenshots of the installed tools, project structure, dependency installation, redacted connection configuration, connection test, API code, website, CRUD operations, database changes and startup output.

For the three-to-five-minute demonstration video, show the application and database together so the viewer can see documents change after each action.

## 9. Common errors and troubleshooting

| Error | Cause / solution |
|---|---|
| Cannot find module 'express' | Run `npm install` in the project folder. |
| Set JWT_SECRET (32+ characters) in .env | Create or correct the private secret in `.env`, then restart Node.js. |
| MongoServerSelectionError / ReplicaSetNoPrimary | Ensure the existing MongoDB replica set is running and has a writable primary. Check that the URI host, port and replica set name match. |
| Copy is not defined | `Copy-Item` is a PowerShell command, not a mongosh command. |
| Cannot set properties of null (setting 'hidden') | Restore the required `demo-banner` element in `public/index.html`; ensure the JavaScript files load correctly. |
| Old event editor / poster upload missing | Verify version with `npm pkg get version`; use the complete 4.0 source code with both shared JavaScript modules. |
| Event not visible on the homepage | Verify the correct database and `active: true`; clear active search filters. |
| Administrator login fails | Use the actual administrator account created during setup. Editing `.env` alone does not change an existing password. |
| npm audit reports vulnerabilities | Review the report with `npm audit`. Test compatible updates rather than automatically forcing major dependency changes. |

## 10. Testing, security and limitations

Run the included checks:

```powershell
npm run check
npm test
```

These check JavaScript syntax, mocked frontend and API flows, ticket inventory rules, legacy compatibility and PDF structure. The supplied tests passed during original packaging, but the working database and browser must also be verified on the computer where the project is installed.

Passwords are stored as bcrypt hashes. Authentication uses expiring JWTs, and protected backend routes verify roles and ticket ownership. The project is a local educational simulation, not a production-hardened online ticketing or payment platform. QR codes identify tickets but do not implement a gate check-in system. The PDF generator uses basic fonts with limited non-English character support.

## 11. Source code submission

Submit the project as a ZIP file or a shared Git repository. Include the source folders, tests, `package.json`, `package-lock.json` if generated, `.env.example`, `.gitignore` and this README.

Exclude:
- `node_modules/`
- `.env` and any environment backups containing secrets
- MongoDB data directories, private database dumps and temporary files

For an existing database, keep its original data directory and configuration. Upgrading the project files does not require deleting or recreating the database.

**Project purpose:** Academic demonstration of MongoDB connectivity, CRUD, REST APIs, authentication, schema validation, indexes, aggregation and transactions.
