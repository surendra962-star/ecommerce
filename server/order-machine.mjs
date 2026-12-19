export const fulfilmentLabels = {
  confirmed: "Order confirmed",
  order_received: "Order received",
  out_for_delivery: "Out for delivery",
  delivery_failed: "Delivery attempt failed",
  cod_collected: "Cash collected",
  pending_payment: "Awaiting payment",
  paid: "Payment received",
  processing: "Preparing",
  shipped: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const allowedFulfilmentTransitions = {
  paid: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
};

export function nextFulfilmentStatuses(status) {
  return allowedFulfilmentTransitions[status] || [];
}

export function canTransitionFulfilment(from, to) {
  return (allowedFulfilmentTransitions[from] || []).includes(to);
}

export const customerEventByStatus = {
  confirmed: "order_confirmed",
  order_received: "order_received",
  delivery_failed: "delivery_failed",
  cod_collected: "cod_collected",
  pending_payment: "order_received",
  paid: "payment_confirmed",
  processing: "preparation_started",
  shipped: "dispatched",
  delivered: "delivered",
  cancelled: "cancelled",
  refunded: "refunded",
};
