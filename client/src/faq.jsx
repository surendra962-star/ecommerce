import { Link } from "react-router-dom";
const questions = [
  ["How do I pay?", "Orders are paid in cash on delivery. The checkout shows the final amount including delivery and tax."],
  ["How do I check delivery availability?", "Enter your six-digit PIN code on a product page or at checkout to see the available delivery area."],
  ["How can I track an order?", "Open your account’s orders or use Find order with the order number, email and delivery phone number."],
  ["How do I request a return, exchange or refund?", "For delivered orders, open the order in your account and submit a request for the store to review."],
  ["Can I order in bulk?", "Contact the bakery with the products, quantities and date you need."],
];
export default function Faq() {
  return <main className="wrap section faq-page"><p className="eyebrow">Customer support</p><h1 className="page-title">Frequently asked questions</h1>
    {questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
    <p><Link className="button button-dark" to="/contact">Contact the bakery</Link></p>
  </main>;
}
