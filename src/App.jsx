
import React, { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import Mt from "./Mt.jpeg";
import "./App.css";

const ORDERS_KEY = "mohanTexOrders";
const CUSTOMERS_KEY = "mohanTexCustomers";
const COUNTER_KEY = "mohanTexNextOrderNumber";

const today = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .split("T")[0];
};

const emptyItem = () => ({ details: "", qty: "", rate: "" });

const initialForm = () => ({
  date: today(),
  customer: "",
  address: "",
  size: "",
  gst: "5",
  handle: "Seeri",
  printing: "",
  folding: "",
  deliveryDate: "",
  items: [emptyItem()],
});

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getItemAmount = (item) =>
  Number(item.qty || 0) * Number(item.rate || 0);

const getSubtotal = (items = []) =>
  items.reduce((sum, item) => sum + getItemAmount(item), 0);

const getGSTAmount = (subtotal, gst) =>
  subtotal * (Number(gst || 0) / 100);

const getOrderTotal = (order) => {
  const subtotal = Number(
    order.subtotal ??
      getSubtotal(
        order.items || [{ qty: order.qty, rate: order.rate }]
      )
  );

  const gstAmount = Number(
    order.gstAmount ?? getGSTAmount(subtotal, order.gst)
  );

  return Number(order.total ?? subtotal + gstAmount);
};

const getQuantity = (items = []) =>
  items.reduce((sum, item) => sum + Number(item.qty || 0), 0);

const formatDate = (date) => {
  if (!date) return "-";
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN");
};

const readStorage = (key, fallback) => {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
};

// Remove only the three specified old Harsha orders.
const isOldHarshaOrder = (order) => {
  const customer = String(order.customer || "").trim().toLowerCase();
  const address = String(order.address || "").trim().toLowerCase();
  const qty = Number(order.qty ?? getQuantity(order.items || []));
  const size = String(order.size || "").replace(/\s/g, "").toLowerCase();

  return (
    customer === "harsha" &&
    address.includes("villupuram") &&
    ((qty === 222 && size === "15") ||
      (qty === 22 && size === "15*18"))
  );
};

const getNextOrderNumber = (orders) => {
  const savedCounter = Number(localStorage.getItem(COUNTER_KEY) || 1);

  const highestExistingNumber = orders.reduce((highest, order) => {
    const number = Number(
      String(order.orderNo || order.orderNumber || "").replace(
        /[^0-9]/g,
        ""
      )
    );
    return Math.max(highest, number || 0);
  }, 0);

  return Math.max(savedCounter, highestExistingNumber + 1, 1);
};

function App() {
  const [orders, setOrders] = useState(() => {
    const savedOrders = readStorage(ORDERS_KEY, []);
    return savedOrders.filter((order) => !isOldHarshaOrder(order));
  });

  const [form, setForm] = useState(initialForm);
  const [activeTab, setActiveTab] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");
  const [notificationPermission, setNotificationPermission] = useState(
    "Notification" in window ? Notification.permission : "unsupported"
  );

  const customerSuggestions = useMemo(
    () => readStorage(CUSTOMERS_KEY, []),
    []
  );

  // Save orders automatically.
  useEffect(() => {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    localStorage.setItem(
      COUNTER_KEY,
      String(getNextOrderNumber(orders))
    );
  }, [orders]);

  // Toast message.
  const showToast = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3500);
  };

  // Request notification permission.
  const enableNotifications = async () => {
    if (!("Notification" in window)) {
      setNotificationPermission("unsupported");
      showToast("This browser does not support notifications.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission === "granted") {
        new Notification("MOHAN TEX", {
          body: "Notifications are enabled successfully!",
        });
        showToast("Notifications enabled successfully!");
      } else if (permission === "denied") {
        showToast(
          "Notifications are blocked. Please allow them in browser settings."
        );
      } else {
        showToast("Notification permission was not granted.");
      }
    } catch {
      showToast("Unable to enable notifications.");
    }
  };

  // Ask for notification permission when the app opens.
  useEffect(() => {
    if (!("Notification" in window)) {
      setNotificationPermission("unsupported");
      return;
    }

    setNotificationPermission(Notification.permission);

    if (Notification.permission === "default") {
      Notification.requestPermission()
        .then((permission) => {
          setNotificationPermission(permission);
        })
        .catch(() => {
          setNotificationPermission(Notification.permission);
        });
    }
  }, []);

  // Send browser notification.
  const sendNotification = (order) => {
    if (
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification(`MOHAN TEX - ORDER #${order.orderNo}`, {
          body: `Delivery reminder for ${order.customer}. Please check whether this order is completed.`,
          tag: `mohan-tex-${order.id}`,
        });
      } catch (error) {
        console.error("Notification error:", error);
      }
    }
  };

  const updateField = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const updateItem = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      items: previous.items.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      ),
    }));
  };

  const addItem = () => {
    setForm((previous) => ({
      ...previous,
      items: [...previous.items, emptyItem()],
    }));
  };

  const removeItem = (index) => {
    setForm((previous) => ({
      ...previous,
      items:
        previous.items.length === 1
          ? [emptyItem()]
          : previous.items.filter((_, i) => i !== index),
    }));
  };

  const subtotal = getSubtotal(form.items);
  const gstAmount = getGSTAmount(subtotal, form.gst);
  const total = subtotal + gstAmount;
  const totalQty = getQuantity(form.items);

  // Remember customer details.
  const saveCustomer = (customerData) => {
    const existing = readStorage(CUSTOMERS_KEY, []);

    const updated = [
      {
        customer: customerData.customer,
        address: customerData.address,
        size: customerData.size,
      },
      ...existing.filter(
        (item) =>
          item.customer?.toLowerCase() !==
          customerData.customer.toLowerCase()
      ),
    ];

    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(updated));
  };

  // SAVE ORDER.
  const saveOrder = (event) => {
    event.preventDefault();

    if (!form.customer.trim()) {
      showToast("Please enter customer name.");
      return;
    }

    if (!form.address.trim()) {
      showToast("Please enter customer address.");
      return;
    }

    const validItems = form.items.filter(
      (item) =>
        item.details.trim() ||
        Number(item.qty) > 0 ||
        Number(item.rate) > 0
    );

    if (validItems.length === 0) {
      showToast("Please enter at least one product detail.");
      return;
    }

    if (
      validItems.some(
        (item) =>
          !item.details.trim() ||
          Number(item.qty) <= 0 ||
          Number(item.rate) < 0 ||
          item.qty === "" ||
          item.rate === ""
      )
    ) {
      showToast(
        "Please complete all product details, quantity and rate."
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to save this order?"
    );

    if (!confirmed) return;

    const nextNumber = getNextOrderNumber(orders);
    const orderSubtotal = getSubtotal(validItems);
    const orderGST = getGSTAmount(orderSubtotal, form.gst);

    const newOrder = {
      id: `${Date.now()}-${nextNumber}`,
      orderNo: nextNumber,
      date: form.date,
      customer: form.customer.trim(),
      address: form.address.trim(),
      size: form.size,
      gst: form.gst,
      gstAmount: orderGST,
      subtotal: orderSubtotal,
      total: orderSubtotal + orderGST,
      qty: getQuantity(validItems),
      handle: form.handle,
      printing: form.printing,
      folding: form.folding,
      deliveryDate: form.deliveryDate,
      items: validItems,
      status: "pending",
      createdAt: new Date().toISOString(),
      completedAt: null,
      notificationSent: false,
      nextReminderAt: null,
    };

    setOrders((previous) => [newOrder, ...previous]);

    localStorage.setItem(
      COUNTER_KEY,
      String(nextNumber + 1)
    );

    saveCustomer(newOrder);
    setForm(initialForm());
    setSelectedOrder(null);
    setActiveTab("pending");

    showToast(
      `ORDER #${nextNumber} added successfully and saved as PENDING!`
    );
  };

  // MARK ORDER COMPLETED.
  const markCompleted = (orderId) => {
    setOrders((previous) =>
      previous.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: "completed",
              completedAt: new Date().toISOString(),
              notificationSent: true,
              nextReminderAt: null,
            }
          : order
      )
    );

    setSelectedOrder(null);
    showToast("Order marked as completed!");
  };

  // MOVE ORDER TO PENDING.
  const markPending = (orderId) => {
    setOrders((previous) =>
      previous.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: "pending",
              completedAt: null,
              notificationSent: false,
              nextReminderAt: null,
            }
          : order
      )
    );

    setSelectedOrder(null);
    setActiveTab("pending");
    showToast("Order moved to pending.");
  };

  // DELETE ORDER.
  const deleteOrder = (orderId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this order permanently?"
    );

    if (!confirmed) return;

    setOrders((previous) =>
      previous.filter((order) => order.id !== orderId)
    );

    setSelectedOrder(null);
    showToast("Order deleted successfully.");
  };

  // DOWNLOAD PDF.
  const downloadPDF = (order) => {
    const pdf = new jsPDF();

    pdf.setFontSize(20);
    pdf.setTextColor(100, 35, 35);
    pdf.text("MOHAN TEX", 15, 20);

    pdf.setFontSize(11);
    pdf.setTextColor(50, 50, 50);

    pdf.text(`ORDER #${order.orderNo}`, 15, 32);
    pdf.text(`Date: ${formatDate(order.date)}`, 15, 40);
    pdf.text(`Customer: ${order.customer}`, 15, 48);
    pdf.text(`Address: ${order.address}`, 15, 56);
    pdf.text(`Size: ${order.size || "-"}`, 15, 64);
    pdf.text(`Handle: ${order.handle || "-"}`, 15, 72);
    pdf.text(`GST: ${order.gst}%`, 15, 80);

    let y = 94;

    pdf.setFont(undefined, "bold");
    pdf.text("Details", 15, y);
    pdf.text("Qty", 105, y);
    pdf.text("Rate", 135, y);
    pdf.text("Amount", 175, y);

    y += 8;
    pdf.setFont(undefined, "normal");

    (order.items || []).forEach((item) => {
      if (y > 260) {
        pdf.addPage();
        y = 20;
      }

      pdf.text(String(item.details || "-").slice(0, 40), 15, y);
      pdf.text(String(item.qty || 0), 105, y);
      pdf.text(String(item.rate || 0), 135, y);
      pdf.text(money(getItemAmount(item)), 175, y);
      y += 8;
    });

    y += 8;
    pdf.setFont(undefined, "bold");
    pdf.text(`Subtotal: Rs. ${money(order.subtotal)}`, 125, y);

    y += 8;
    pdf.text(
      `GST (${order.gst}%): Rs. ${money(order.gstAmount)}`,
      125,
      y
    );

    y += 8;
    pdf.text(
      `Total: Rs. ${money(getOrderTotal(order))}`,
      125,
      y
    );

    y += 14;
    pdf.setFont(undefined, "normal");
    pdf.text(
      `Delivery Date: ${formatDate(order.deliveryDate)}`,
      15,
      y
    );

    pdf.save(`MohanTex_Order_${order.orderNo}.pdf`);
    showToast("PDF downloaded successfully!");
  };

  // WHATSAPP SHARE.
  const shareWhatsApp = (order) => {
    const itemText = (order.items || [])
      .map(
        (item) =>
          `${item.details || "Product"} | Qty: ${
            item.qty || 0
          } | Rate: ₹${item.rate || 0} | Amount: ₹${money(
            getItemAmount(item)
          )}`
      )
      .join("\n");

    const message = `
MOHAN TEX
ORDER #${order.orderNo}

Customer: ${order.customer}
Address: ${order.address}

${itemText}

GST: ${order.gst}%
Total: ₹${money(getOrderTotal(order))}
Delivery: ${formatDate(order.deliveryDate)}
Status: ${order.status.toUpperCase()}
    `;

    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      "_blank"
    );
  };

  // DELIVERY REMINDER SYSTEM.
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();

      orders.forEach((order) => {
        if (order.status === "completed" || !order.deliveryDate) {
          return;
        }

        const firstReminder = new Date(
          `${order.deliveryDate}T09:00:00`
        );

        const dueForFirstReminder =
          !order.notificationSent && now >= firstReminder;

        const dueForFollowUp =
          order.nextReminderAt &&
          now >= new Date(order.nextReminderAt);

        if (!dueForFirstReminder && !dueForFollowUp) {
          return;
        }

        // Avoid showing the same reminder repeatedly.
        setOrders((previous) =>
          previous.map((item) =>
            item.id === order.id
              ? {
                  ...item,
                  notificationSent: true,
                  nextReminderAt: null,
                }
              : item
          )
        );

        // Browser notification.
        sendNotification(order);

        // Ask whether the order is completed.
        const confirmed = window.confirm(
          `MOHAN TEX REMINDER\n\nORDER #${order.orderNo}\nCustomer: ${order.customer}\n\nHas this order been completed successfully?\n\nOK = Completed\nCancel = Remind me again after 5 hours`
        );

        if (confirmed) {
          markCompleted(order.id);
        } else {
          setOrders((previous) =>
            previous.map((item) =>
              item.id === order.id
                ? {
                    ...item,
                    status: "pending",
                    notificationSent: true,
                    nextReminderAt: new Date(
                      Date.now() + 5 * 60 * 60 * 1000
                    ).toISOString(),
                  }
                : item
            )
          );
        }
      });
    };

    checkReminders();

    const interval = window.setInterval(checkReminders, 60000);

    return () => window.clearInterval(interval);
  }, [orders]);

  // FILTER ORDERS.
  const filteredOrders = orders.filter((order) => {
    const matchesTab =
      activeTab === "all" ||
      (activeTab === "pending" && order.status === "pending") ||
      (activeTab === "completed" && order.status === "completed") ||
      (activeTab === "upcoming" &&
        order.status === "pending" &&
        order.deliveryDate &&
        new Date(`${order.deliveryDate}T00:00:00`) >=
          new Date(`${today()}T00:00:00`));

    const searchText = search.toLowerCase();

    const matchesSearch =
      String(order.orderNo).includes(searchText) ||
      order.customer.toLowerCase().includes(searchText) ||
      order.address.toLowerCase().includes(searchText);

    return matchesTab && matchesSearch;
  });

  // DASHBOARD COUNTS.
  const pendingCount = orders.filter(
    (order) => order.status === "pending"
  ).length;

  const completedCount = orders.filter(
    (order) => order.status === "completed"
  ).length;

  const upcomingCount = orders.filter(
    (order) =>
      order.status === "pending" &&
      order.deliveryDate &&
      new Date(`${order.deliveryDate}T00:00:00`) >=
        new Date(`${today()}T00:00:00`)
  ).length;

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <div className="brand-icon">
            <img src={Mt} alt="Mohan Tex logo" />
          </div>

          <div>
            <h1>MOHAN TEX</h1>
            <p>Order Management System</p>
          </div>
        </div>

        <div className="header-date">
          {new Date().toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </div>
      </header>

      <main className="main-container">
        {/* NOTIFICATION SETTINGS */}
        <section className="notification-section">
          <div>
            <h3>Delivery Notifications</h3>
            <p>
              {notificationPermission === "granted"
                ? "Browser notifications are enabled."
                : notificationPermission === "denied"
                ? "Notifications are blocked in your browser settings."
                : notificationPermission === "unsupported"
                ? "This browser does not support notifications."
                : "Enable browser notifications for delivery reminders."}
            </p>
          </div>

          <div className="notification-controls">
            <span className={`status ${
              notificationPermission === "granted"
                ? "completed"
                : "pending"
            }`}>
              {notificationPermission === "granted"
                ? "ENABLED"
                : notificationPermission.toUpperCase()}
            </span>

            {notificationPermission !== "granted" &&
              notificationPermission !== "unsupported" && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={enableNotifications}
                >
                  Enable Notifications
                </button>
              )}
          </div>
        </section>

        {/* DASHBOARD */}
        <section className="dashboard">
          <div className="stat-card">
            <span>Total Orders</span>
            <h2>{orders.length}</h2>
          </div>

          <div className="stat-card">
            <span>Pending Orders</span>
            <h2>{pendingCount}</h2>
          </div>

          <div className="stat-card">
            <span>Completed Orders</span>
            <h2>{completedCount}</h2>
          </div>

          <div className="stat-card">
            <span>Upcoming Deliveries</span>
            <h2>{upcomingCount}</h2>
          </div>
        </section>

        {/* CREATE ORDER FORM */}
        <section className="form-section">
          <div className="section-heading">
            <div>
              <h2>Create New Order</h2>
              <p>Enter customer and product details below.</p>
            </div>
          </div>

          <form onSubmit={saveOrder}>
            <div className="form-grid">
              <div className="form-group">
                <label>Order Date</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) =>
                    updateField("date", e.target.value)
                  }
                />
              </div>

              <div className="form-group">
                <label>Customer Name *</label>
                <input
                  type="text"
                  list="customer-list"
                  placeholder="Enter customer name"
                  value={form.customer}
                  onChange={(e) => {
                    const value = e.target.value;
                    updateField("customer", value);

                    const match = customerSuggestions.find(
                      (item) =>
                        item.customer?.toLowerCase() ===
                        value.toLowerCase()
                    );

                    if (match) {
                      setForm((previous) => ({
                        ...previous,
                        address: match.address || "",
                        size: match.size || "",
                      }));
                    }
                  }}
                  required
                />

                <datalist id="customer-list">
                  {customerSuggestions.map((item, index) => (
                    <option key={index} value={item.customer} />
                  ))}
                </datalist>
              </div>

              <div className="form-group">
                <label>Address *</label>
                <input
                  type="text"
                  list="address-list"
                  placeholder="Enter customer address"
                  value={form.address}
                  onChange={(e) =>
                    updateField("address", e.target.value)
                  }
                  required
                />

                <datalist id="address-list">
                  {customerSuggestions.map((item, index) => (
                    <option key={index} value={item.address} />
                  ))}
                </datalist>
              </div>

              <div className="form-group">
                <label>Size</label>
                <input
                  type="text"
                  list="size-list"
                  placeholder="Enter size"
                  value={form.size}
                  onChange={(e) =>
                    updateField("size", e.target.value)
                  }
                />

                <datalist id="size-list">
                  {customerSuggestions.map((item, index) => (
                    <option key={index} value={item.size} />
                  ))}
                </datalist>
              </div>

              <div className="form-group">
                <label>GST</label>
                <select
                  value={form.gst}
                  onChange={(e) =>
                    updateField("gst", e.target.value)
                  }
                >
                  <option value="5">5%</option>
                  <option value="18">18%</option>
                </select>
              </div>

              <div className="form-group">
                <label>Handle</label>
                <select
                  value={form.handle}
                  onChange={(e) =>
                    updateField("handle", e.target.value)
                  }
                >
                  <option value="Seeri">Seeri</option>
                  <option value="PVC Stick">PVC Stick</option>
                </select>
              </div>

              <div className="form-group">
                <label>Printing</label>
                <input
                  type="text"
                  placeholder="Printing details"
                  value={form.printing}
                  onChange={(e) =>
                    updateField("printing", e.target.value)
                  }
                />
              </div>

              <div className="form-group">
                <label>Folding</label>
                <input
                  type="text"
                  placeholder="Folding details"
                  value={form.folding}
                  onChange={(e) =>
                    updateField("folding", e.target.value)
                  }
                />
              </div>

              <div className="form-group">
                <label>Delivery Date</label>
                <input
                  type="date"
                  value={form.deliveryDate}
                  onChange={(e) =>
                    updateField("deliveryDate", e.target.value)
                  }
                />
              </div>
            </div>

            {/* PRODUCT DETAILS */}
            <div className="items-heading">
              <h3>Product Details</h3>

              <button
                type="button"
                className="secondary-button"
                onClick={addItem}
              >
                + Add Item
              </button>
            </div>

            <div className="items-table-wrapper">
              <table className="items-table">
                <thead>
                  <tr>
                    <th>Details</th>
                    <th>Qty / Pcs</th>
                    <th>Rate</th>
                    <th>Amount</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {form.items.map((item, index) => (
                    <tr key={index}>
                      <td>
                        <input
                          type="text"
                          placeholder="Product details"
                          value={item.details}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "details",
                              e.target.value
                            )
                          }
                        />
                      </td>

                      <td>
                        <input
                          type="number"
                          min="0"
                          placeholder="Qty"
                          value={item.qty}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "qty",
                              e.target.value
                            )
                          }
                        />
                      </td>

                      <td>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Rate"
                          value={item.rate}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "rate",
                              e.target.value
                            )
                          }
                        />
                      </td>

                      <td className="amount-cell">
                        ₹{money(getItemAmount(item))}
                      </td>

                      <td>
                        <button
                          type="button"
                          className="remove-item-button"
                          onClick={() => removeItem(index)}
                          title="Remove item"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* TOTALS */}
            <div className="total-section">
              <div>
                <span>Total Quantity</span>
                <strong>{totalQty}</strong>
              </div>

              <div>
                <span>Subtotal</span>
                <strong>₹{money(subtotal)}</strong>
              </div>

              <div>
                <span>GST ({form.gst}%)</span>
                <strong>₹{money(gstAmount)}</strong>
              </div>

              <div className="grand-total">
                <span>Grand Total</span>
                <strong>₹{money(total)}</strong>
              </div>
            </div>

            <button type="submit" className="primary-button">
              Save Order
            </button>
          </form>
        </section>

        {/* ORDER HISTORY */}
        <section className="orders-section">
          <div className="section-heading">
            <div>
              <h2>Order History</h2>
              <p>View and manage all your orders.</p>
            </div>

            <input
              className="search-input"
              type="search"
              placeholder="Search order or customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* ORDER TABS */}
          <div className="tabs">
            <button
              className={activeTab === "all" ? "active" : ""}
              onClick={() => setActiveTab("all")}
            >
              All Orders ({orders.length})
            </button>

            <button
              className={activeTab === "pending" ? "active" : ""}
              onClick={() => setActiveTab("pending")}
            >
              Pending ({pendingCount})
            </button>

            <button
              className={activeTab === "upcoming" ? "active" : ""}
              onClick={() => setActiveTab("upcoming")}
            >
              Upcoming ({upcomingCount})
            </button>

            <button
              className={activeTab === "completed" ? "active" : ""}
              onClick={() => setActiveTab("completed")}
            >
              Completed ({completedCount})
            </button>
          </div>

          {/* ORDER CARDS */}
          {filteredOrders.length === 0 ? (
            <div className="empty-state">
              <h3>No orders found</h3>
              <p>Your orders will appear here after saving.</p>
            </div>
          ) : (
            <div className="orders-grid">
              {filteredOrders.map((order) => (
                <article className="order-card" key={order.id}>
                  <div className="order-card-header">
                    <h3>ORDER #{order.orderNo}</h3>

                    <span
                      className={`status ${
                        order.status === "completed"
                          ? "completed"
                          : "pending"
                      }`}
                    >
                      {order.status}
                    </span>
                  </div>

                  <div className="customer-info">
                    <h3>{order.customer}</h3>
                    <p>{order.address}</p>
                  </div>

                  <div className="order-details">
                    <p>
                      Qty: <strong>{order.qty}</strong>
                    </p>

                    <p>
                      Size: <strong>{order.size || "-"}</strong>
                    </p>

                    <p>
                      GST: <strong>{order.gst}%</strong>
                    </p>

                    <p>
                      Total:{" "}
                      <strong>₹{money(getOrderTotal(order))}</strong>
                    </p>

                    <p>
                      Delivery:{" "}
                      <strong>{formatDate(order.deliveryDate)}</strong>
                    </p>
                  </div>

                  {order.status === "completed" &&
                    order.completedAt && (
                      <p className="completed-date">
                        ✓ Completed on:{" "}
                        {new Date(order.completedAt).toLocaleString(
                          "en-IN"
                        )}
                      </p>
                    )}

                  <div className="order-actions">
                    <button
                      onClick={() => downloadPDF(order)}
                      className="action-button"
                    >
                      ↓ PDF
                    </button>

                    <button
                      onClick={() => shareWhatsApp(order)}
                      className="action-button whatsapp-button"
                    >
                      WhatsApp
                    </button>

                    <button
                      onClick={() => setSelectedOrder(order)}
                      className="action-button"
                    >
                      Details
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="order-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>ORDER #{selectedOrder.orderNo}</h2>

              <button
                onClick={() => setSelectedOrder(null)}
                className="modal-close"
              >
                ×
              </button>
            </div>

            <h3>{selectedOrder.customer}</h3>
            <p>{selectedOrder.address}</p>

            <div className="modal-details">
              <p>
                Order Date:{" "}
                <strong>{formatDate(selectedOrder.date)}</strong>
              </p>

              <p>
                Size: <strong>{selectedOrder.size || "-"}</strong>
              </p>

              <p>
                Handle:{" "}
                <strong>{selectedOrder.handle || "-"}</strong>
              </p>

              <p>
                Printing:{" "}
                <strong>{selectedOrder.printing || "-"}</strong>
              </p>

              <p>
                Folding:{" "}
                <strong>{selectedOrder.folding || "-"}</strong>
              </p>

              <p>
                Delivery:{" "}
                <strong>
                  {formatDate(selectedOrder.deliveryDate)}
                </strong>
              </p>
            </div>

            <h3>Product Details</h3>

            <div className="items-table-wrapper">
              <table className="items-table">
                <thead>
                  <tr>
                    <th>Details</th>
                    <th>Qty</th>
                    <th>Rate</th>
                    <th>Amount</th>
                  </tr>
                </thead>

                <tbody>
                  {(selectedOrder.items || []).map((item, index) => (
                    <tr key={index}>
                      <td>{item.details || "-"}</td>
                      <td>{item.qty || 0}</td>
                      <td>{item.rate || 0}</td>
                      <td>₹{money(getItemAmount(item))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="modal-total">
              <p>
                Subtotal:{" "}
                <strong>₹{money(selectedOrder.subtotal)}</strong>
              </p>

              <p>
                GST ({selectedOrder.gst}%):{" "}
                <strong>₹{money(selectedOrder.gstAmount)}</strong>
              </p>

              <h3>
                Grand Total: ₹{money(getOrderTotal(selectedOrder))}
              </h3>
            </div>

            <div className="modal-actions">
              {selectedOrder.status === "pending" ? (
                <button
                  className="primary-button"
                  onClick={() => markCompleted(selectedOrder.id)}
                >
                  ✓ Mark Completed
                </button>
              ) : (
                <button
                  className="secondary-button"
                  onClick={() => markPending(selectedOrder.id)}
                >
                  Move to Pending
                </button>
              )}

              <button
                className="action-button"
                onClick={() => downloadPDF(selectedOrder)}
              >
                Download PDF
              </button>

              <button
                className="action-button whatsapp-button"
                onClick={() => shareWhatsApp(selectedOrder)}
              >
                Share WhatsApp
              </button>

              <button
                className="delete-button"
                onClick={() => deleteOrder(selectedOrder.id)}
              >
                Delete Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUCCESS MESSAGE */}
      {toast && <div className="toast">{toast}</div>}

      <footer className="footer">
        <p>
          © {new Date().getFullYear()} Mohan Tex. All Rights Reserved.
        </p>
      </footer>
    </div>
  );
}

export default App;
