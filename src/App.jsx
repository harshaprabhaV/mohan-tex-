import React, { useEffect, useMemo, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import Mt from "./Mt.jpeg";
import "./App.css";

const ORDERS_KEY = "mohanTexOrders";
const CUSTOMERS_KEY = "mohanTexCustomers";
const COUNTER_KEY = "mohanTexLastOrderNo";

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

const readStorage = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

const newProduct = () => ({
  id: `${Date.now()}-${Math.random()}`,
  particulars: "",
  qty: "",
  rate: "",
});

const newForm = () => ({
  date: today(),
  customer: "",
  address: "",
  size: "",
  gst: "5",
  handle: "Seeri",
  printing: "",
  folding: "",
  deliveryDate: "",
  products: [newProduct()],
});

const formatOrderNumber = (number) =>
  `MT-${String(number).padStart(4, "0")}`;

const formatDate = (value) => {
  if (!value) return "-";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN");
};

const amountOf = (product) =>
  Number(product.qty || 0) * Number(product.rate || 0);

const subtotalOf = (products = []) =>
  products.reduce((sum, product) => sum + amountOf(product), 0);

const quantityOf = (products = []) =>
  products.reduce((sum, product) => sum + Number(product.qty || 0), 0);

const money = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const totalOf = (order) => {
  const subtotal =
    Number(order.subtotal) || subtotalOf(order.products || []);

  const gstAmount =
    order.gstAmount !== undefined
      ? Number(order.gstAmount)
      : subtotal * (Number(order.gst || 0) / 100);

  return Number(order.total ?? subtotal + gstAmount);
};

const highestOrderNo = (orders) =>
  orders.reduce(
    (highest, order) => Math.max(highest, Number(order.orderNo) || 0),
    0
  );

// Text box with a dark-themed suggestion dropdown (saved values).
function SuggestInput({ value, onChange, suggestions, placeholder, required }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const query = value.trim().toLowerCase();
  const matches = suggestions
    .filter(
      (item) =>
        item.toLowerCase().includes(query) && item.toLowerCase() !== query
    )
    .slice(0, 6);

  const pick = (item) => {
    onChange(item);
    setOpen(false);
    setActive(-1);
  };

  const handleKeyDown = (event) => {
    if (!open || matches.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % matches.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index <= 0 ? matches.length - 1 : index - 1));
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      pick(matches[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="suggest">
      <input
        type="text"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        required={required}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={handleKeyDown}
      />

      {open && matches.length > 0 && (
        <ul className="suggest-list">
          {matches.map((item, index) => (
            <li
              key={item}
              className={index === active ? "active" : ""}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(item);
              }}
            >
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function App() {
  const [orders, setOrders] = useState(() =>
    readStorage(ORDERS_KEY, []).map((order) => ({
      ...order,
      products:
        order.products ||
        (order.items || []).map((item) => ({
          id: `${Date.now()}-${Math.random()}`,
          particulars: item.particulars || item.details || "",
          qty: item.qty || "",
          rate: item.rate || "",
        })),
      status: order.status || "pending",
    }))
  );

  // Order numbers start at 1 and only go up (MT-0001, MT-0002, ...).
  const [lastOrderNo, setLastOrderNo] = useState(() =>
    Math.max(
      Number(readStorage(COUNTER_KEY, 0)) || 0,
      highestOrderNo(readStorage(ORDERS_KEY, []))
    )
  );

  const [form, setForm] = useState(newForm);
  const [customers, setCustomers] = useState(() =>
    readStorage(CUSTOMERS_KEY, [])
  );
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [toast, setToast] = useState("");
  const [notificationPermission, setNotificationPermission] = useState(() =>
    "Notification" in window ? Notification.permission : "unsupported"
  );

  const reminderLock = useRef(new Set());
  const toastTimer = useRef(null);

  useEffect(() => {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(customers));
  }, [customers]);

  useEffect(() => {
    localStorage.setItem(COUNTER_KEY, JSON.stringify(lastOrderNo));
  }, [lastOrderNo]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (message) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  };

  const updateForm = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  const updateProduct = (id, field, value) => {
    setForm((previous) => ({
      ...previous,
      products: previous.products.map((product) =>
        product.id === id ? { ...product, [field]: value } : product
      ),
    }));
  };

  const addProduct = () => {
    setForm((previous) => ({
      ...previous,
      products: [...previous.products, newProduct()],
    }));
  };

  const removeProduct = (id) => {
    setForm((previous) => ({
      ...previous,
      products:
        previous.products.length === 1
          ? [newProduct()]
          : previous.products.filter((product) => product.id !== id),
    }));
  };

  const customerNames = useMemo(
    () => [...new Set(customers.map((item) => item.customer).filter(Boolean))],
    [customers]
  );

  const addressSuggestions = useMemo(
    () => [...new Set(customers.map((item) => item.address).filter(Boolean))],
    [customers]
  );

  const sizeSuggestions = useMemo(
    () => [...new Set(customers.map((item) => item.size).filter(Boolean))],
    [customers]
  );

  const nextOrderNo = Math.max(lastOrderNo, highestOrderNo(orders)) + 1;

  const subtotal = subtotalOf(form.products);
  const gstAmount = subtotal * (Number(form.gst) / 100);
  const grandTotal = subtotal + gstAmount;
  const totalQuantity = quantityOf(form.products);

  const saveCustomerDetails = (customer, address, size) => {
    setCustomers((previous) => {
      const filtered = previous.filter(
        (item) =>
          item.customer?.trim().toLowerCase() !==
          customer.trim().toLowerCase()
      );
      return [{ customer: customer.trim(), address, size }, ...filtered];
    });
  };

  const handleCustomerTyping = (value) => {
    const match = customers.find(
      (item) =>
        item.customer?.trim().toLowerCase() === value.trim().toLowerCase()
    );

    setForm((previous) => ({
      ...previous,
      customer: value,
      ...(match
        ? { address: match.address || "", size: match.size || "" }
        : {}),
    }));
  };

  const saveOrder = (event) => {
    event.preventDefault();

    if (!form.customer.trim()) {
      showToast("Please enter the customer name.");
      return;
    }

    if (!form.address.trim()) {
      showToast("Please enter the customer address.");
      return;
    }

    const products = form.products.filter(
      (product) =>
        product.particulars.trim() ||
        product.qty !== "" ||
        product.rate !== ""
    );

    if (products.length === 0) {
      showToast("Please enter at least one product.");
      return;
    }

    const invalidProduct = products.some(
      (product) =>
        !product.particulars.trim() ||
        product.qty === "" ||
        Number(product.qty) <= 0 ||
        product.rate === "" ||
        Number(product.rate) < 0
    );

    if (invalidProduct) {
      showToast("Complete particulars, quantity and rate for every product.");
      return;
    }

    const orderNo = nextOrderNo;
    const orderSubtotal = subtotalOf(products);
    const orderGST = orderSubtotal * (Number(form.gst) / 100);

    const order = {
      id: `${Date.now()}-${orderNo}`,
      orderNo,
      date: form.date,
      customer: form.customer.trim(),
      address: form.address.trim(),
      size: form.size.trim(),
      gst: Number(form.gst),
      handle: form.handle,
      printing: form.printing.trim(),
      folding: form.folding.trim(),
      deliveryDate: form.deliveryDate,
      products: products.map((product) => ({
        ...product,
        qty: Number(product.qty),
        rate: Number(product.rate),
      })),
      quantity: quantityOf(products),
      subtotal: orderSubtotal,
      gstAmount: orderGST,
      total: orderSubtotal + orderGST,
      status: "pending",
      createdAt: new Date().toISOString(),
      completedAt: null,
      nextReminderAt: form.deliveryDate
        ? new Date(`${form.deliveryDate}T09:00:00`).toISOString()
        : null,
    };

    setOrders((previous) => [order, ...previous]);
    setLastOrderNo(orderNo);
    saveCustomerDetails(order.customer, order.address, order.size);
    setForm(newForm());
    setActiveTab("pending");
    showToast(`Order ${formatOrderNumber(orderNo)} saved successfully!`);
  };

  const markCompleted = (orderId) => {
    setOrders((previous) =>
      previous.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: "completed",
              completedAt: new Date().toISOString(),
              nextReminderAt: null,
            }
          : order
      )
    );
    setSelectedOrder(null);
    showToast("Order moved to Completed successfully.");
  };

  const markPending = (orderId) => {
    setOrders((previous) =>
      previous.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: "pending",
              completedAt: null,
              nextReminderAt: order.deliveryDate
                ? new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString()
                : null,
            }
          : order
      )
    );
    setSelectedOrder(null);
    setActiveTab("pending");
    showToast("Order moved to Pending.");
  };

  const deleteOrder = (orderId) => {
    if (!window.confirm("Delete this order permanently?")) return;
    setOrders((previous) => previous.filter((order) => order.id !== orderId));
    setSelectedOrder(null);
    showToast("Order deleted successfully.");
  };

  const enableNotifications = async () => {
    if (!("Notification" in window)) {
      showToast("This browser does not support notifications.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission === "granted") {
        new Notification("MOHAN TEX", {
          body: "Delivery reminders are enabled.",
        });
        showToast("Notifications enabled.");
      } else {
        showToast("Notification permission was not granted.");
      }
    } catch {
      showToast("Could not enable notifications.");
    }
  };

  // Ask about orders when their reminder time arrives.
  // A declined reminder is rescheduled for five hours later.
  useEffect(() => {
    const checkReminders = () => {
      const now = Date.now();

      orders.forEach((order) => {
        if (
          order.status === "completed" ||
          !order.nextReminderAt ||
          new Date(order.nextReminderAt).getTime() > now ||
          reminderLock.current.has(order.id)
        ) {
          return;
        }

        reminderLock.current.add(order.id);

        if ("Notification" in window && Notification.permission === "granted") {
          try {
            new Notification(`MOHAN TEX - ${formatOrderNumber(order.orderNo)}`, {
              body: `Delivery check for ${order.customer}.`,
              tag: `order-${order.id}`,
            });
          } catch {
            // The confirmation prompt below still works.
          }
        }

        const completed = window.confirm(
          `MOHAN TEX DELIVERY REMINDER\n\n` +
            `Order: ${formatOrderNumber(order.orderNo)}\n` +
            `Customer: ${order.customer}\n` +
            `Delivery date: ${formatDate(order.deliveryDate)}\n\n` +
            `Have you completed this order?\n\n` +
            `OK = Yes, move to Completed\n` +
            `Cancel = No, remind again after 5 hours`
        );

        setOrders((previous) =>
          previous.map((item) =>
            item.id === order.id
              ? completed
                ? {
                    ...item,
                    status: "completed",
                    completedAt: new Date().toISOString(),
                    nextReminderAt: null,
                  }
                : {
                    ...item,
                    status: "pending",
                    nextReminderAt: new Date(
                      Date.now() + 5 * 60 * 60 * 1000
                    ).toISOString(),
                  }
              : item
          )
        );

        showToast(
          completed
            ? `${formatOrderNumber(order.orderNo)} marked Completed.`
            : "Reminder scheduled again after 5 hours."
        );

        window.setTimeout(() => {
          reminderLock.current.delete(order.id);
        }, 1000);
      });
    };

    checkReminders();
    const interval = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(interval);
  }, [orders]);

  // PDF: dark pages, light text, all form details and every product.
  const downloadPDF = (order) => {
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    const bottomLimit = pageHeight - 18;
    let y = 0;

    const colors = {
      background: [20, 21, 26],
      panel: [34, 36, 44],
      panel2: [43, 44, 53],
      gold: [213, 173, 101],
      cream: [244, 231, 208],
      purple: [197, 178, 218],
      white: [245, 244, 240],
      muted: [190, 187, 192],
      red: [255, 100, 110],
    };

    const drawPageBackground = () => {
      pdf.setFillColor(...colors.background);
      pdf.rect(0, 0, pageWidth, pageHeight, "F");
    };

    const drawHeader = (continued = false) => {
      drawPageBackground();

      pdf.setFillColor(...colors.panel);
      pdf.roundedRect(margin, 10, contentWidth, 29, 3, 3, "F");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(18);
      pdf.setTextColor(...colors.gold);
      pdf.text("MOHAN TEX", margin + 7, 21);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(...colors.muted);
      pdf.text("ORDER MANAGEMENT / ORDER SUMMARY", margin + 7, 28);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(...colors.cream);
      pdf.text(formatOrderNumber(order.orderNo), pageWidth - margin - 7, 21, {
        align: "right",
      });

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(...colors.muted);
      pdf.text(
        continued ? "CONTINUED" : `Order date: ${formatDate(order.date)}`,
        pageWidth - margin - 7,
        28,
        { align: "right" }
      );

      y = 47;
    };

    const footer = () => {
      pdf.setDrawColor(...colors.panel2);
      pdf.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(...colors.muted);
      pdf.text("MOHAN TEX", margin, pageHeight - 7);
      pdf.text(
        `Page ${pdf.internal.getNumberOfPages()}`,
        pageWidth - margin,
        pageHeight - 7,
        { align: "right" }
      );
    };

    const ensureSpace = (height) => {
      if (y + height > bottomLimit) {
        footer();
        pdf.addPage();
        drawHeader(true);
      }
    };

    const drawSectionTitle = (title) => {
      ensureSpace(12);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(...colors.gold);
      pdf.text(title, margin, y + 5);
      y += 10;
    };

    const drawField = (label, value, width = contentWidth) => {
      const lines = pdf.splitTextToSize(String(value || "-"), width - 8);
      const height = Math.max(13, 7 + lines.length * 4.2);

      ensureSpace(height + 2);

      pdf.setFillColor(...colors.panel);
      pdf.roundedRect(margin, y, width, height, 2, 2, "F");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(...colors.purple);
      pdf.text(label.toUpperCase(), margin + 4, y + 5);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(...colors.white);
      pdf.text(lines, margin + 4, y + 10);

      y += height + 3;
    };

    drawHeader();

    drawSectionTitle("CUSTOMER INFORMATION");
    drawField("Customer name", order.customer);
    drawField("Address", order.address);
    drawField("Size", order.size);

    drawSectionTitle("ORDER INFORMATION");
    drawField("Order number", formatOrderNumber(order.orderNo));
    drawField("Order date", formatDate(order.date));
    drawField("Delivery date", formatDate(order.deliveryDate));
    drawField("GST", `${order.gst}%`);
    drawField("Handle", order.handle);
    drawField("Folding", order.folding);

    // Printing instructions highlighted in red.
    const printingLines = pdf.splitTextToSize(
      String(order.printing || "-"),
      contentWidth - 10
    );
    const printingHeight = Math.max(17, 12 + printingLines.length * 4.2);

    ensureSpace(printingHeight + 5);

    pdf.setFillColor(55, 29, 34);
    pdf.setDrawColor(...colors.red);
    pdf.roundedRect(margin, y, contentWidth, printingHeight, 2, 2, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(...colors.red);
    pdf.text("PRINTING INSTRUCTIONS", margin + 5, y + 6);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(255, 190, 190);
    pdf.text(printingLines, margin + 5, y + 12);

    y += printingHeight + 5;

    drawSectionTitle("PRODUCTS");

    const products = order.products || [];

    products.forEach((product, index) => {
      const particularsLines = pdf.splitTextToSize(
        String(product.particulars || "-"),
        contentWidth - 10
      );
      const cardHeight = Math.max(31, 18 + particularsLines.length * 4);

      ensureSpace(cardHeight + 4);

      pdf.setFillColor(...colors.panel);
      pdf.roundedRect(margin, y, contentWidth, cardHeight, 2, 2, "F");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(...colors.gold);
      pdf.text(`PRODUCT ${index + 1}`, margin + 5, y + 6);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(...colors.white);
      pdf.text(particularsLines, margin + 5, y + 12);

      const detailY = y + cardHeight - 5;

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(...colors.purple);
      pdf.text(`QTY: ${product.qty}`, margin + 5, detailY);
      pdf.text(`RATE: Rs. ${money(product.rate)}`, margin + 55, detailY);
      pdf.text(
        `AMOUNT: Rs. ${money(amountOf(product))}`,
        pageWidth - margin - 5,
        detailY,
        { align: "right" }
      );

      y += cardHeight + 4;
    });

    drawSectionTitle("PAYMENT SUMMARY");

    [
      ["Total quantity", quantityOf(products)],
      ["Subtotal", `Rs. ${money(order.subtotal)}`],
      [`GST (${order.gst}%)`, `Rs. ${money(order.gstAmount)}`],
    ].forEach(([label, value]) => {
      ensureSpace(12);
      pdf.setFillColor(...colors.panel);
      pdf.roundedRect(margin, y, contentWidth, 10, 2, 2, "F");

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(...colors.muted);
      pdf.text(String(label), margin + 5, y + 6.5);

      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(...colors.white);
      pdf.text(String(value), pageWidth - margin - 5, y + 6.5, {
        align: "right",
      });

      y += 12;
    });

    ensureSpace(17);
    pdf.setFillColor(63, 49, 30);
    pdf.setDrawColor(...colors.gold);
    pdf.roundedRect(margin, y, contentWidth, 14, 2, 2, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(...colors.gold);
    pdf.text("GRAND TOTAL", margin + 5, y + 9);

    pdf.setFontSize(11);
    pdf.setTextColor(...colors.cream);
    pdf.text(`Rs. ${money(totalOf(order))}`, pageWidth - margin - 5, y + 9, {
      align: "right",
    });

    y += 19;

    drawField("Order status", order.status.toUpperCase());
    if (order.completedAt) {
      drawField(
        "Completed on",
        new Date(order.completedAt).toLocaleString("en-IN")
      );
    }

    footer();
    pdf.save(`MohanTex_${formatOrderNumber(order.orderNo)}.pdf`);
    showToast("Professional order PDF downloaded.");
  };

  const shareWhatsApp = (order) => {
    const productText = (order.products || [])
      .map(
        (product, index) =>
          `${index + 1}. ${product.particulars} | Qty: ${product.qty} | Rate: Rs.${money(
            product.rate
          )} | Amount: Rs.${money(amountOf(product))}`
      )
      .join("\n");

    const message = [
      "MOHAN TEX",
      `Order: ${formatOrderNumber(order.orderNo)}`,
      `Customer: ${order.customer}`,
      `Address: ${order.address}`,
      `Size: ${order.size || "-"}`,
      `Handle: ${order.handle}`,
      `Printing: ${order.printing || "-"}`,
      `Folding: ${order.folding || "-"}`,
      `Order date: ${formatDate(order.date)}`,
      `Delivery date: ${formatDate(order.deliveryDate)}`,
      "",
      "PRODUCTS",
      productText,
      "",
      `GST: ${order.gst}%`,
      `Subtotal: Rs.${money(order.subtotal)}`,
      `GST amount: Rs.${money(order.gstAmount)}`,
      `Total: Rs.${money(totalOf(order))}`,
      `Status: ${order.status.toUpperCase()}`,
    ].join("\n");

    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      "_blank"
    );
  };

  const filteredOrders = orders.filter((order) => {
    const matchesTab =
      activeTab === "all" ||
      (activeTab === "pending" && order.status === "pending") ||
      (activeTab === "completed" && order.status === "completed");

    const query = search.trim().toLowerCase();

    const matchesSearch =
      !query ||
      String(order.orderNo).includes(query) ||
      formatOrderNumber(order.orderNo).toLowerCase().includes(query) ||
      (order.customer || "").toLowerCase().includes(query) ||
      (order.address || "").toLowerCase().includes(query);

    return matchesTab && matchesSearch;
  });

  const pendingCount = orders.filter((o) => o.status === "pending").length;
  const completedCount = orders.filter((o) => o.status === "completed").length;

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <div className="brand-icon">
            <img src={Mt} alt="Mohan Tex" />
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
        <section className="notification-section">
          <div className="notification-text">
            <span
              className={`notification-dot ${
                notificationPermission === "granted" ? "on" : ""
              }`}
            />
            <div>
              <h3>Delivery Notifications</h3>
              <p>
                {notificationPermission === "granted"
                  ? "Browser notifications are enabled."
                  : notificationPermission === "unsupported"
                  ? "This browser does not support notifications."
                  : "Enable notifications to receive delivery reminders."}
              </p>
            </div>
          </div>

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
        </section>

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
        </section>

        <section className="form-section">
          <div className="section-heading">
            <div>
              <h2>Create New Order</h2>
              <p>Enter the order information below.</p>
            </div>
          </div>

          <form onSubmit={saveOrder}>
            <div className="form-grid">
              <div className="form-group">
                <label>Order Number</label>
                <div className="order-number-field">
                  {formatOrderNumber(nextOrderNo)}
                  <span>Auto</span>
                </div>
              </div>

              <div className="form-group">
                <label>Order Date</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => updateForm("date", e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Customer Name *</label>
                <SuggestInput
                  placeholder="Enter customer name"
                  value={form.customer}
                  onChange={handleCustomerTyping}
                  suggestions={customerNames}
                  required
                />
              </div>

              <div className="form-group">
                <label>Address *</label>
                <SuggestInput
                  placeholder="Enter customer address"
                  value={form.address}
                  onChange={(value) => updateForm("address", value)}
                  suggestions={addressSuggestions}
                  required
                />
              </div>

              <div className="form-group">
                <label>Size</label>
                <SuggestInput
                  placeholder="Enter size"
                  value={form.size}
                  onChange={(value) => updateForm("size", value)}
                  suggestions={sizeSuggestions}
                />
              </div>

              <div className="form-group">
                <label>GST</label>
                <select
                  value={form.gst}
                  onChange={(e) => updateForm("gst", e.target.value)}
                >
                  <option value="5">5%</option>
                  <option value="18">18%</option>
                </select>
              </div>

              <div className="form-group">
                <label>Handle</label>
                <select
                  value={form.handle}
                  onChange={(e) => updateForm("handle", e.target.value)}
                >
                  <option value="Seeri">Seeri</option>
                  <option value="PVC Stick">PVC Stick</option>
                </select>
              </div>

              <div className="form-group">
                <label>Folding</label>
                <input
                  type="text"
                  placeholder="Enter folding details"
                  value={form.folding}
                  onChange={(e) => updateForm("folding", e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Delivery Date</label>
                <input
                  type="date"
                  min={form.date}
                  value={form.deliveryDate}
                  onChange={(e) => updateForm("deliveryDate", e.target.value)}
                />
              </div>

              <div className="form-group full-width">
                <label>Printing</label>
                <textarea
                  placeholder="Enter printing instructions"
                  value={form.printing}
                  onChange={(e) => updateForm("printing", e.target.value)}
                  rows={3}
                />
              </div>
            </div>

            {/* PRODUCTS — part of the same form, no separate box */}
            <div className="products-block">
              {form.products.map((product, index) => (
                <div className="product-row" key={product.id}>
                  <span className="product-index">{index + 1}</span>

                  <div className="pf pf-particulars">
                    <label>Particulars</label>
                    <input
                      type="text"
                      placeholder="Enter product particulars"
                      value={product.particulars}
                      onChange={(e) =>
                        updateProduct(product.id, "particulars", e.target.value)
                      }
                    />
                  </div>

                  <div className="pf pf-qty">
                    <label>Qty</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Enter quantity"
                      value={product.qty}
                      onChange={(e) =>
                        updateProduct(product.id, "qty", e.target.value)
                      }
                    />
                  </div>

                  <div className="pf pf-rate">
                    <label>Rate</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Enter rate"
                      value={product.rate}
                      onChange={(e) =>
                        updateProduct(product.id, "rate", e.target.value)
                      }
                    />
                  </div>

                  <div className="pf pf-amount">
                    <label>Amount</label>
                    <div className="product-amount">
                      ₹{money(amountOf(product))}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="remove-item-button"
                    onClick={() => removeProduct(product.id)}
                    title="Remove product"
                    aria-label={`Remove product ${index + 1}`}
                  >
                    ×
                  </button>
                </div>
              ))}

              <button
                type="button"
                className="add-product-button"
                onClick={addProduct}
              >
                + Add another product
              </button>
            </div>

            <div className="total-section">
              <div>
                <span>Total Quantity</span>
                <strong>{totalQuantity}</strong>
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
                <strong>₹{money(grandTotal)}</strong>
              </div>
            </div>

            <button type="submit" className="primary-button">
              Save Order
            </button>
          </form>
        </section>

        <section className="orders-section">
          <div className="section-heading">
            <h2>Order History</h2>
            <input
              className="search-input"
              type="search"
              placeholder="Search order or customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="tabs">
            <button
              type="button"
              className={activeTab === "all" ? "active" : ""}
              onClick={() => setActiveTab("all")}
            >
              All ({orders.length})
            </button>

            <button
              type="button"
              className={activeTab === "pending" ? "active" : ""}
              onClick={() => setActiveTab("pending")}
            >
              Pending ({pendingCount})
            </button>

            <button
              type="button"
              className={activeTab === "completed" ? "active" : ""}
              onClick={() => setActiveTab("completed")}
            >
              Completed ({completedCount})
            </button>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="empty-state">
              <h3>No orders found</h3>
              <p>Saved orders will appear here.</p>
            </div>
          ) : (
            <div className="orders-grid">
              {filteredOrders.map((order) => (
                <article className="order-card" key={order.id}>
                  <div className="order-card-header">
                    <h3>{formatOrderNumber(order.orderNo)}</h3>
                    <span
                      className={`status ${
                        order.status === "completed" ? "completed" : "pending"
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
                      Order Date: <strong>{formatDate(order.date)}</strong>
                    </p>
                    <p>
                      Delivery Date:{" "}
                      <strong>{formatDate(order.deliveryDate)}</strong>
                    </p>
                    <p>
                      Size: <strong>{order.size || "-"}</strong>
                    </p>
                    <p>
                      Handle: <strong>{order.handle}</strong>
                    </p>
                    <p>
                      Quantity: <strong>{quantityOf(order.products)}</strong>
                    </p>
                    <p>
                      Total: <strong>₹{money(totalOf(order))}</strong>
                    </p>
                  </div>

                  {order.status === "completed" && order.completedAt && (
                    <p className="completed-date">
                      Completed:{" "}
                      {new Date(order.completedAt).toLocaleString("en-IN")}
                    </p>
                  )}

                  <div className="order-actions">
                    <button
                      type="button"
                      className="action-button"
                      onClick={() => downloadPDF(order)}
                    >
                      Download PDF
                    </button>

                    <button
                      type="button"
                      className="action-button whatsapp-button"
                      onClick={() => shareWhatsApp(order)}
                    >
                      WhatsApp
                    </button>

                    <button
                      type="button"
                      className="action-button"
                      onClick={() => setSelectedOrder(order)}
                    >
                      View Details
                    </button>

                    {order.status === "pending" ? (
                      <button
                        type="button"
                        className="action-button success-button"
                        onClick={() => markCompleted(order.id)}
                      >
                        ✓ Successful
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="action-button"
                        onClick={() => markPending(order.id)}
                      >
                        Move to Pending
                      </button>
                    )}

                    <button
                      type="button"
                      className="delete-button"
                      onClick={() => deleteOrder(order.id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {selectedOrder && (
        <div className="modal-overlay" onClick={() => setSelectedOrder(null)}>
          <div className="order-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{formatOrderNumber(selectedOrder.orderNo)}</h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedOrder(null)}
              >
                ×
              </button>
            </div>

            <div className="modal-details">
              <p>
                Customer: <strong>{selectedOrder.customer}</strong>
              </p>
              <p>
                Address: <strong>{selectedOrder.address}</strong>
              </p>
              <p>
                Size: <strong>{selectedOrder.size || "-"}</strong>
              </p>
              <p>
                Order Date: <strong>{formatDate(selectedOrder.date)}</strong>
              </p>
              <p>
                Delivery Date:{" "}
                <strong>{formatDate(selectedOrder.deliveryDate)}</strong>
              </p>
              <p>
                GST: <strong>{selectedOrder.gst}%</strong>
              </p>
              <p>
                Handle: <strong>{selectedOrder.handle}</strong>
              </p>
              <p>
                Folding: <strong>{selectedOrder.folding || "-"}</strong>
              </p>
              <p className="modal-printing">
                Printing: <strong>{selectedOrder.printing || "-"}</strong>
              </p>
            </div>

            <h3>Products</h3>

            <div className="modal-products">
              {(selectedOrder.products || []).map((product, index) => (
                <div className="modal-product" key={product.id || index}>
                  <span className="product-index">{index + 1}</span>
                  <div className="modal-product-name">
                    {product.particulars}
                  </div>
                  <div className="modal-product-meta">
                    {product.qty} × ₹{money(product.rate)}
                    <strong>₹{money(amountOf(product))}</strong>
                  </div>
                </div>
              ))}
            </div>

            <div className="modal-total">
              <p>
                Subtotal <strong>₹{money(selectedOrder.subtotal)}</strong>
              </p>
              <p>
                GST ({selectedOrder.gst}%){" "}
                <strong>₹{money(selectedOrder.gstAmount)}</strong>
              </p>
              <h3>Grand Total: ₹{money(totalOf(selectedOrder))}</h3>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="action-button"
                onClick={() => downloadPDF(selectedOrder)}
              >
                Download PDF
              </button>

              {selectedOrder.status === "pending" ? (
                <button
                  type="button"
                  className="action-button success-button"
                  onClick={() => markCompleted(selectedOrder.id)}
                >
                  ✓ Successful
                </button>
              ) : (
                <button
                  type="button"
                  className="action-button"
                  onClick={() => markPending(selectedOrder.id)}
                >
                  Move to Pending
                </button>
              )}

              <button
                type="button"
                className="delete-button"
                onClick={() => deleteOrder(selectedOrder.id)}
              >
                Delete Order
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}

      <footer className="footer">
        <p>© {new Date().getFullYear()} Mohan Tex. All Rights Reserved.</p>
      </footer>
    </div>
  );
}

export default App;
