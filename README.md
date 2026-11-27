
# Smart Expense Tracker

A modern, responsive expense tracker built using HTML, CSS, JavaScript, Node.js, Express and MongoDB Atlas.

Manage your money, manage your future.

## Features

- Add, edit and delete transactions
- Track income and expenses
- View total balance
- Monthly expense tracking
- Search and filter transactions
- Charts and visual reports
- Offline support using IndexedDB
- Automatic synchronization with MongoDB Atlas
- Progressive Web App (PWA) support
- Responsive user interface

## Technologies Used

- HTML5
- CSS3
- JavaScript
- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- IndexedDB
- Chart.js

## Project Structure

```text
smart-expense-tracker/
├── index.html
├── style.css
├── script.js
├── offline-db.js
├── sw.js
├── manifest.webmanifest
├── icons/
├── vendor/
└── backend/
    ├── server.js
    ├── package.json
    ├── models/
    │   ├── db.js
    │   ├── Expense.js
    │   └── Transaction.js
    └── routes/
        ├── expenseRoutes.js
        └── transactionRoutes.js
```

## Installation

1. Clone this repository:

```bash
git clone https://github.com/sohailchilimuttur-oss/smart-expense-tracker.git
```

2. Open the backend folder:

```bash
cd smart-expense-tracker/backend
```

3. Install dependencies:

```bash
npm install
```

4. Create a `.env` file inside the backend folder and add your MongoDB connection string:

```env
MONGODB_URI=your_mongodb_connection_string
PORT=5000
```

5. Start the backend:

```bash
node server.js
```

6. Open the application at:

```text
http://localhost:5000
```

## Offline Support

The application uses IndexedDB to store transactions locally and supports synchronization with MongoDB when an internet connection is available.

## Developer

**Sohail Chilimuttur**

GitHub: https://github.com/sohailchilimuttur-oss

## License

This project is licensed under the MIT License.
