import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag, ArrowLeft, Trash2, ChevronRight, Plus, Minus, CheckCircle2, Shield, AlertCircle, Pencil, Check } from "lucide-react";
import PageTransition from "../components/PageTransition";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { apiCall, formatProductImage } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import PointsEarnedPopup from "../components/PointsEarnedPopup";
import ColorSwatches from "../components/ColorSwatches";
import { availableColors } from "../utils/shopColors";
import { goToCheckout, readPaymentReturn, clearPaymentReturn, checkPayment, cancelPayment } from "../utils/payments";
import LocalPrice from "../components/LocalPrice";

const isTicket = (item) => item.type === "ticket" || String(item.title || "").toLowerCase().includes("spectator pass");


const Cart = () => {
  const [items, setItems] = React.useState(() => {
    try {
      const stored = localStorage.getItem("rogue_cart_items");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error("Failed to load cart items from localStorage:", e);
    }
    return [];
  });

  React.useEffect(() => {
    localStorage.setItem("rogue_cart_items", JSON.stringify(items));
  }, [items]);

  const { user } = useAuth();
  const navigate = useNavigate();
  const [coupon, setCoupon] = React.useState("");
  const [couponMessage, setCouponMessage] = React.useState("");
  const [discount, setDiscount] = React.useState(0);
  const [appliedCoupon, setAppliedCoupon] = React.useState(null);

  const [showCheckout, setShowCheckout] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isSuccess, setIsSuccess] = React.useState(false);
  const [cardholderName, setCardholderName] = React.useState(user?.name || "");
  const [receiptItems, setReceiptItems] = React.useState(null); // what was paid for (from the server after Stripe)
  const [returnNotice, setReturnNotice] = React.useState(null);
  const [shippingAddress, setShippingAddress] = React.useState("");
  const [buyerEmail, setBuyerEmail] = React.useState("");
  const needsShipping = items.some((item) => !isTicket(item));
  const hasTickets = items.some(isTicket);
  const [formError, setFormError] = React.useState("");

  const [successMessages, setSuccessMessages] = React.useState({
    msg_shop: 'Thank you! Your order has been processed securely. Your items will be processed and shipped shortly.',
    msg_spectator: 'Thank you! Your order has been processed securely. Your spectator passes will be activated shortly.',
    msg_combined: 'Thank you! Your order has been processed securely. Your items will be shipped shortly and your spectator passes will be activated shortly.'
  });

  React.useEffect(() => {
    const fetchMessages = async () => {
      try {
        const res = await apiCall("/contact/success-messages", "GET");
        if (res) {
          setSuccessMessages(prev => ({
            ...prev,
            ...res
          }));
        }
      } catch (err) {
        console.error("Error fetching success messages:", err);
      }
    };
    fetchMessages();
  }, []);

  const validateCardDetails = () => {
    if (needsShipping && !shippingAddress.trim()) {
      return "Shipping address is required.";
    }
    const email = (user?.email || buyerEmail).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return "Please enter a valid email address for your receipt.";
    }
    if (hasTickets && !user) {
      return "Please log in to buy event tickets. Tickets are linked to your account.";
    }
    if (!cardholderName.trim()) {
      return "Your full name is required.";
    }
    return null;
  };

  const removeItem = (index) => {
    setEdit(null);
    setItems(items.filter((_, i) => i !== index));
  };

  const updateQty = (index, newQty) => {
    if (newQty < 1) return;
    setItems(items.map((item, i) => (i === index ? { ...item, qty: newQty } : item)));
  };

  const updateNotes = (index, notes) => {
    setItems(items.map((item, i) => (i === index ? { ...item, notes: notes.slice(0, 2000) } : item)));
  };

  // Edit an item's options (size, color) in the bag before paying (Curtis, Dec 9).
  // The product's current sizes / colors / prices come from the shop; the line keeps its quantity and comments.
  const [edit, setEdit] = React.useState(null); // { index, loading, product, size, color, error }
  const openEdit = async (index) => {
    const item = items[index];
    if (String(item.id).length <= 8) { navigate(`/product/${item.id}`); return; } // built-in sample products: their page
    setEdit({ index, loading: true, product: null, size: item.size || "", color: item.color || "", error: "" });
    try {
      const p = await apiCall(`/shop/${item.id}`, "GET");
      const product = {
        price: Number(p.price) || Number(item.price) || 0,
        img: formatProductImage(p.image_url),
        sizes: Array.isArray(p.sizes) ? p.sizes.filter((s) => s && s.size) : [],
        colors: availableColors(p),
      };
      setEdit((e) => (e && e.index === index ? { ...e, loading: false, product } : e));
    } catch {
      setEdit((e) => (e && e.index === index ? { ...e, loading: false, error: "Could not load this product's options. Please try again." } : e));
    }
  };
  const saveEdit = () => {
    const { index, product, size, color } = edit;
    if (product.sizes.length > 0 && !size) { setEdit({ ...edit, error: "Please select your correct size." }); return; }
    if (product.colors.length > 0 && !color) { setEdit({ ...edit, error: "Please choose a color." }); return; }
    const old = items[index];
    const sizeRow = product.sizes.find((s) => s.size === size);
    const colorRow = product.colors.find((c) => c.name === color);
    const updated = { ...old, size, color, price: sizeRow && sizeRow.price != null && sizeRow.price !== "" ? Number(sizeRow.price) : product.price, img: colorRow?.image || product.img || old.img };
    // the same product with the same options and comments already in the bag: put them together
    const twin = items.findIndex((it, i) => i !== index && it.id === updated.id && (it.size || "") === size && (it.color || "") === color && (it.notes || "") === (updated.notes || ""));
    setItems(twin > -1
      ? items.map((it, i) => (i === twin ? { ...it, qty: it.qty + updated.qty } : it)).filter((_, i) => i !== index)
      : items.map((it, i) => (i === index ? updated : it)));
    setEdit(null);
  };

  const subtotal = items.reduce((acc, item) => acc + (item.price * item.qty), 0);

  const applyCoupon = async () => {
    if (!coupon.trim()) return;
    try {
      setCouponMessage("Validating coupon...");
      const response = await apiCall("/coupons/validate", "POST", {
        code: coupon,
        subtotal: subtotal,
        items: items.map(item => ({
          id: item.id,
          title: item.title,
          price: parseFloat(item.price),
          qty: parseInt(item.qty),
          category: item.category || null
        })),
        checkoutType: "shop",
        userId: user?.id || null,
        customerEmail: user?.email || buyerEmail || null
      }, user?.token);

      if (response && response.valid) {
        setAppliedCoupon(response);
        setDiscount(parseFloat(response.discountAmount) || 0);
        setCouponMessage(`✓ ${response.code} APPLIED! Saved $${parseFloat(response.discountAmount).toFixed(2)}`);
      } else {
        setAppliedCoupon(null);
        setDiscount(0);
        setCouponMessage(`✗ ${response?.message || "Invalid coupon code."}`);
      }
    } catch (err) {
      // apiCall throws on 4xx, so the server's reason ("expired", "minimum purchase"...) arrives here.
      console.error("Error applying coupon:", err);
      setAppliedCoupon(null);
      setDiscount(0);
      setCouponMessage(`✗ ${err.message && err.message !== "Something went wrong" ? err.message : "Could not validate this coupon right now."}`);
    }
  };

  React.useEffect(() => {
    if (appliedCoupon) {
      const newSubtotal = items.reduce((acc, item) => acc + (item.price * item.qty), 0);
      if (newSubtotal === 0) {
        setAppliedCoupon(null);
        setDiscount(0);
        setCouponMessage("");
        return;
      }
      if (appliedCoupon.discountType === "percentage") {
        const newDiscount = newSubtotal * (parseFloat(appliedCoupon.discountValue) / 100);
        setDiscount(Math.min(newDiscount, newSubtotal));
      } else {
        setDiscount(Math.min(parseFloat(appliedCoupon.discountValue), newSubtotal));
      }
    }
  }, [items, appliedCoupon]);

  // Rewards program: the member's level discount (Bronze 5% … Ambassador 40%), checked again at checkout
  const [rewardQuote, setRewardQuote] = React.useState(null);
  const [paidBreakdown, setPaidBreakdown] = React.useState(null);
  // the points popup opens as soon as a confirmed order's points are credited
  const [pointsPopup, setPointsPopup] = React.useState(null);
  React.useEffect(() => {
    if (paidBreakdown?.pointsEarned > 0) setPointsPopup({ points: paidBreakdown.pointsEarned, balance: paidBreakdown.pointsBalance ?? null });
  }, [paidBreakdown]);
  const [usePoints, setUsePoints] = React.useState(false); // pay part of the order with reward points
  const quoteKey = items.map((i) => `${i.id}:${i.qty}:${i.type || ""}`).join("|");
  React.useEffect(() => {
    if (!items.length) { setRewardQuote(null); return undefined; } // visitors who aren't logged in still see the points they'd earn
    let cancelled = false;
    apiCall("/rewards/quote", "POST", { items: items.map((i) => ({ id: i.id, qty: i.qty, type: i.type || "product", eventId: i.eventId || null })), redeemPoints: usePoints ? 1000000000 : 0, couponDiscount: discount }, user?.token)
      .then((q) => { if (!cancelled) setRewardQuote(q || null); })
      .catch(() => { if (!cancelled) setRewardQuote(null); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteKey, user?.token, usePoints, discount]);
  const redemption = rewardQuote?.redemption?.enabled ? rewardQuote.redemption : null;
  const rewardAmount = rewardQuote ? Number(rewardQuote.amount) || 0 : 0;
  const stacking = !!rewardQuote?.allowCouponStacking;
  const useReward = rewardAmount > 0 && (stacking || discount === 0 || rewardAmount > discount);
  const couponApplied = discount > 0 && (stacking || !useReward);
  const couponPart = couponApplied ? discount : 0;
  const rewardPart = useReward ? Math.min(rewardAmount, Math.max(0, subtotal - couponPart)) : 0;
  const beforePoints = Math.max(0, subtotal - couponPart - rewardPart);
  const pointsPart = usePoints && redemption ? Math.min(Number(redemption.amount) || 0, beforePoints) : 0;
  const pointsUsed = pointsPart > 0 ? redemption.points : 0;
  const total = Math.max(0, beforePoints - pointsPart);
  const savings = subtotal - total;

  // Back from Stripe: show the receipt once the payment is confirmed, or say nothing was charged.
  React.useEffect(() => {
    const back = readPaymentReturn();
    if (!back.status) return;
    clearPaymentReturn();
    if (back.status === "cancelled") {
      cancelPayment(back.ref, user?.token);
      setReturnNotice({ type: "info", text: "Payment cancelled. Nothing was charged and your bag is still here." });
      return;
    }
    if (back.status !== "success" || !back.sessionId) return;
    setShowCheckout(true);
    setIsProcessing(true);
    checkPayment(back.sessionId, user?.token)
      .then((r) => {
        const order = r?.order;
        if (r?.payment?.status === "paid" && order) {
          setReceiptItems((order.items || []).map((i) => ({ id: i.product_name, title: i.product_name, qty: i.quantity, price: Number(i.price), size: i.size, color: i.color, type: i.event_id ? "ticket" : "product" })));
          setPaidBreakdown({ total: Number(order.total), pointsEarned: Number(r.pointsEarned) || 0, pointsBalance: r.pointsBalance });
          setItems([]);
          localStorage.removeItem("rogue_cart_items");
          setIsProcessing(false);
          setIsSuccess(true);
        } else {
          setIsProcessing(false);
          setShowCheckout(false);
          setReturnNotice({ type: "error", text: r?.payment?.status === "pending" ? "Your payment is still being confirmed by the bank. We'll message you as soon as it goes through." : "The payment did not go through. Nothing was charged." });
        }
      })
      .catch((e) => {
        setIsProcessing(false);
        setShowCheckout(false);
        setReturnNotice({ type: "error", text: e.message || "We could not confirm the payment. Please check Profile → Messages or contact us." });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <PageTransition>
      <div style={{ background: "#0A0A0A", color: "white", minHeight: "100vh", fontFamily: "'Inter', sans-serif", display: "flex", flexDirection: "column" }}>
        <Navbar />
        {pointsPopup && <PointsEarnedPopup points={pointsPopup.points} balance={pointsPopup.balance} onClose={() => setPointsPopup(null)} />}

        <div className="cart-page" style={{ padding: "180px 5% 120px", maxWidth: "1200px", width: "100%", boxSizing: "border-box", margin: "0 auto", flex: 1 }}>
          <Link to="/shop" style={{ display: "flex", alignItems: "center", gap: "8px", color: "rgba(255,255,255,0.4)", textDecoration: "none", fontSize: "14px", fontWeight: "700", marginBottom: "40px", transition: "color 0.2s" }} onMouseEnter={e => e.currentTarget.style.color = "white"} onMouseLeave={e => e.currentTarget.style.color = "rgba(255,255,255,0.4)"}>
            <ArrowLeft size={16} /> BACK TO SHOP
          </Link>

          {returnNotice && (
            <div role="status" style={{ marginBottom: "28px", background: returnNotice.type === "error" ? "rgba(239,68,68,0.1)" : "rgba(255,106,0,0.08)", border: `1px solid ${returnNotice.type === "error" ? "rgba(239,68,68,0.4)" : "rgba(255,106,0,0.3)"}`, color: "white", padding: "14px 18px", borderRadius: "14px", fontSize: "14px", fontWeight: 700, display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "center" }}>
              <span>{returnNotice.text}</span>
              <button type="button" onClick={() => setReturnNotice(null)} aria-label="Close" style={{ background: "none", border: "none", color: "rgba(255,255,255,0.6)", cursor: "pointer", fontSize: "16px" }}>✕</button>
            </div>
          )}

          <div className="cart-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 400px", gap: "60px" }}>

            {/* ITEM LIST */}
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontSize: "40px", fontWeight: "950", textTransform: "uppercase", marginBottom: "40px" }}>YOUR SHOPPING <span style={{ color: "#FF6A00" }}>BAG</span></h1>

              {items.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                  {items.map((item, index) => {
                    const uniqueKey = `${item.id}-${item.size || ""}-${item.color || ""}-${index}`;
                    return (
                      <div key={uniqueKey} className="cart-item" style={{ background: "#161616", borderRadius: "24px", padding: "24px", display: "flex", gap: "24px", border: `1px solid ${edit?.index === index ? "rgba(255,106,0,0.5)" : "rgba(255,255,255,0.05)"}`, transition: "all 0.3s ease" }}>
                        <img loading="lazy" decoding="async" src={formatProductImage(item.img)} alt={item.title} style={{ width: "120px", height: "120px", borderRadius: "16px", objectFit: "contain", objectPosition: "center", background: "#0d0d0d", padding: "6px", boxSizing: "border-box", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                          <div>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginBottom: "8px", alignItems: "flex-start" }}>
                              <h3 style={{ fontSize: "18px", fontWeight: "800", textTransform: "none", letterSpacing: "-0.01em", minWidth: 0, overflowWrap: "anywhere" }}>{item.title}{isTicket(item) && <span style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#FF6A00", marginTop: "4px" }}>Event ticket{item.eventDate ? ` · ${new Date(item.eventDate).toLocaleDateString()}` : ""}</span>}</h3>
                              <div style={{ fontSize: "18px", fontWeight: "900", color: "#FF6A00", whiteSpace: "nowrap" }}>${(item.price * item.qty).toFixed(2)}</div>
                            </div>

                            {/* Selected Options Label */}
                            {(item.size || item.color) && (
                              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
                                {item.size && <span style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)", padding: "4px 10px", borderRadius: "6px", fontSize: "10px", fontWeight: "800", color: "rgba(255,255,255,0.5)" }}>{item.size}</span>}
                                {item.color && <span style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)", padding: "4px 10px", borderRadius: "6px", fontSize: "10px", fontWeight: "800", color: "rgba(255,255,255,0.5)" }}>{item.color}</span>}
                              </div>
                            )}
                            {edit?.index === index && (
                              <div className="cart-edit" style={{ background: "#0f0f0f", border: "1px solid rgba(255,106,0,0.3)", borderRadius: "14px", padding: "14px", marginBottom: "12px" }}>
                                <div style={{ fontSize: "10px", fontWeight: 900, color: "#FF6A00", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "10px" }}>Change options</div>
                                {edit.loading ? <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "13px" }}>Loading options…</div> : edit.product ? (
                                  <>
                                    {edit.product.sizes.length > 0 && (
                                      <div>
                                        <div style={{ fontSize: "10px", fontWeight: 900, color: "rgba(255,255,255,0.45)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "8px" }}>Size{edit.size ? <span style={{ color: "white", marginLeft: 6 }}>· {edit.size}</span> : null}</div>
                                        <div role="radiogroup" aria-label="Size" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                          {edit.product.sizes.map((s) => {
                                            const on = edit.size === s.size;
                                            return (
                                              <button key={s.size} type="button" role="radio" aria-checked={on} onClick={() => setEdit({ ...edit, size: s.size, error: "" })}
                                                style={{ minWidth: "64px", padding: "8px 12px", borderRadius: "12px", cursor: "pointer", fontSize: "12px", fontWeight: 900, display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", background: on ? "#FF6A00" : "rgba(255,255,255,0.03)", color: on ? "white" : "rgba(255,255,255,0.7)", border: on ? "2px solid #FF6A00" : "1px solid rgba(255,255,255,0.1)" }}>
                                                <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>{on && <Check size={11} />}{s.size}</span>
                                                {s.price != null && s.price !== "" && <span style={{ fontSize: "10px", fontWeight: 700, opacity: 0.85 }}>${Number(s.price).toFixed(2)}</span>}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}
                                    <ColorSwatches colors={edit.product.colors} value={edit.color} onChange={(name) => setEdit({ ...edit, color: name, error: "" })} size={28} compact={edit.product.sizes.length === 0} />
                                    {edit.product.sizes.length === 0 && edit.product.colors.length === 0 && <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "13px" }}>This product has no size or color to choose.</div>}
                                  </>
                                ) : null}
                                {edit.error && <div role="alert" style={{ color: "#ef4444", fontSize: "12px", fontWeight: 800, marginTop: "10px" }}>{edit.error}</div>}
                                <div style={{ display: "flex", gap: "8px", marginTop: "14px", flexWrap: "wrap" }}>
                                  {edit.product && <button type="button" onClick={saveEdit} style={{ background: "#FF6A00", color: "white", border: "none", borderRadius: "10px", padding: "9px 18px", fontSize: "12px", fontWeight: 900, cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}><Check size={14} /> SAVE CHANGES</button>}
                                  <button type="button" onClick={() => setEdit(null)} style={{ background: "transparent", color: "rgba(255,255,255,0.7)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: "10px", padding: "9px 18px", fontSize: "12px", fontWeight: 900, cursor: "pointer" }}>CANCEL</button>
                                </div>
                              </div>
                            )}
                            {!isTicket(item) && (
                              <textarea
                                aria-label={`Comments for ${item.title}`}
                                value={item.notes || ""}
                                onChange={(e) => updateNotes(index, e.target.value)}
                                rows={2}
                                placeholder="Comments for this item (e.g. the name and record to print on your certificate)"
                                style={{ width: "100%", marginTop: "6px", background: "#0f0f0f", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "10px", padding: "10px 12px", color: "white", fontSize: "13px", fontFamily: "inherit", resize: "vertical", outline: "none" }}
                              />
                            )}
                          </div>

                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "10px" }}>
                            {/* Quantity Controls */}
                            <div style={{ display: "inline-flex", alignItems: "center", background: "rgba(255, 255, 255, 0.02)", border: "1px solid rgba(255, 255, 255, 0.05)", borderRadius: "100px", padding: "4px" }}>
                              <button
                                type="button"
                                onClick={() => updateQty(index, item.qty - 1)}
                                style={{ background: "transparent", border: "none", color: "white", width: "28px", height: "28px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", transition: "0.2s" }}
                                onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.05)"}
                                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                              >
                                <Minus size={12} />
                              </button>
                              <span style={{ color: "white", width: "32px", textAlign: "center", fontSize: "12px", fontWeight: "900" }}>{item.qty}</span>
                              <button
                                type="button"
                                onClick={() => updateQty(index, item.qty + 1)}
                                style={{ background: "transparent", border: "none", color: "white", width: "28px", height: "28px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", transition: "0.2s" }}
                                onMouseEnter={e => e.currentTarget.style.background = "rgba(255,255,255,0.05)"}
                                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                              >
                                <Plus size={12} />
                              </button>
                            </div>

                            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            {!isTicket(item) && (
                              <button
                                type="button"
                                aria-label={`Edit ${item.title}`}
                                onClick={() => (edit?.index === index ? setEdit(null) : openEdit(index))}
                                style={{ background: edit?.index === index ? "rgba(255,106,0,0.12)" : "rgba(255,255,255,0.03)", border: `1px solid ${edit?.index === index ? "rgba(255,106,0,0.4)" : "rgba(255,255,255,0.1)"}`, color: edit?.index === index ? "#FF6A00" : "rgba(255,255,255,0.75)", padding: "8px 16px", borderRadius: "10px", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", fontWeight: "800" }}
                              >
                                <Pencil size={14} /> EDIT
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeItem(index)}
                              style={{
                                background: "rgba(255,255,255,0.03)",
                                border: "1px solid rgba(255,255,255,0.05)",
                                color: "rgba(255,255,255,0.5)",
                                padding: "8px 16px",
                                borderRadius: "10px",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                fontSize: "11px",
                                fontWeight: "800",
                                transition: "all 0.2s"
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = "rgba(239, 68, 68, 0.1)";
                                e.currentTarget.style.color = "#ef4444";
                                e.currentTarget.style.borderColor = "rgba(239, 68, 68, 0.2)";
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = "rgba(255,255,255,0.03)";
                                e.currentTarget.style.color = "rgba(255,255,255,0.5)";
                                e.currentTarget.style.borderColor = "rgba(255,255,255,0.05)";
                              }}
                            >
                              <Trash2 size={14} /> REMOVE
                            </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ textAlign: "center", padding: "100px 0", background: "#111", borderRadius: "32px", border: "1px dashed rgba(255,255,255,0.1)" }}>
                  <ShoppingBag size={64} style={{ opacity: 0.1, marginBottom: "24px", color: "#FF6A00" }} />
                  <p style={{ color: "rgba(255,255,255,0.4)", fontSize: "18px", fontWeight: "700", marginBottom: "32px" }}>Your bag is empty.</p>
                  <Link to="/shop" style={{ textDecoration: "none" }}>
                    <button style={{ background: "#FF6A00", color: "white", border: "none", borderRadius: "100px", padding: "16px 32px", fontWeight: "900", fontSize: "14px", cursor: "pointer" }}>CONTINUE SHOPPING</button>
                  </Link>
                </div>
              )}
            </div>

            {/* SUMMARY */}
            <div className="cart-summary" style={{ background: "#161616", borderRadius: "32px", padding: "40px", height: "fit-content", border: "1px solid rgba(255,255,255,0.05)", minWidth: 0 }}>
              <h2 style={{ fontSize: "20px", fontWeight: "900", textTransform: "uppercase", marginBottom: "32px" }}>ORDER SUMMARY</h2>

              <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "24px" }}>
                {items.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", paddingBottom: "16px", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                    {items.map(item => (
                      <div key={`summary-${item.id}-${item.size || ""}-${item.color || ""}`} style={{ display: "flex", justifyContent: "space-between", color: "white", fontSize: "13px" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                          <span style={{ fontWeight: "700" }}>{item.qty}x {item.title}</span>
                          {(item.size || item.color) && (
                            <div style={{ display: "flex", gap: "5px", flexWrap: "wrap" }}>
                              {item.size && <span style={{ background: "rgba(255,106,0,0.12)", color: "#FF6A00", fontSize: "9px", fontWeight: "900", padding: "2px 7px", borderRadius: "4px", textTransform: "uppercase" }}>{item.size}</span>}
                              {item.color && <span style={{ background: "rgba(255,255,255,0.06)", color: "#aaa", fontSize: "9px", fontWeight: "800", padding: "2px 7px", borderRadius: "4px" }}>{item.color}</span>}
                            </div>
                          )}
                        </div>
                        <span style={{ color: "rgba(255,255,255,0.7)", whiteSpace: "nowrap", paddingLeft: "8px", textAlign: "right" }}>${(item.price * item.qty).toFixed(2)}{rewardQuote?.linePoints?.[item.id] > 0 && <span style={{ display: "block", color: "#FF6A00", fontSize: "10px", fontWeight: 900 }}>★ {(rewardQuote.linePoints[item.id] * item.qty).toLocaleString()} pts</span>}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.6)", fontSize: "14px" }}>
                  <span>Subtotal</span>
                  <span>${subtotal.toFixed(2)}</span>
                </div>
                {couponPart > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#22c55e", fontSize: "14px", fontWeight: "700" }}>
                    <span>Coupon {appliedCoupon ? `(${appliedCoupon.code})` : ''}</span>
                    <span>-${couponPart.toFixed(2)}</span>
                  </div>
                )}
                {rewardPart > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#22c55e", fontSize: "14px", fontWeight: "700" }}>
                    <span>{rewardQuote.level} reward ({rewardQuote.percent}% off)</span>
                    <span>-${rewardPart.toFixed(2)}</span>
                  </div>
                )}
                {redemption && redemption.available > 0 && (
                  <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", background: "rgba(255,106,0,0.06)", border: "1px solid rgba(255,106,0,0.25)", borderRadius: "12px", padding: "12px", cursor: "pointer" }}>
                    <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} style={{ marginTop: "3px", width: "16px", height: "16px", accentColor: "#FF6A00" }} />
                    <span style={{ fontSize: "13px", lineHeight: 1.45 }}>
                      <strong style={{ color: "white" }}>Use my reward points</strong>
                      <span style={{ display: "block", color: "rgba(255,255,255,0.55)", fontSize: "12px" }}>
                        You have {Number(redemption.available).toLocaleString()} points ({Number(redemption.pointsPerDollar).toLocaleString()} points = $1 off).
                        {redemption.minPoints > redemption.available ? ` You need at least ${Number(redemption.minPoints).toLocaleString()} points to use them.` : ""}
                        {usePoints && pointsPart === 0 && redemption.minPoints <= redemption.available ? " Nothing in your bag can be paid with points." : ""}
                      </span>
                    </span>
                  </label>
                )}
                {pointsPart > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#22c55e", fontSize: "14px", fontWeight: "700" }}>
                    <span>{pointsUsed.toLocaleString()} reward points</span>
                    <span>-${pointsPart.toFixed(2)}</span>
                  </div>
                )}
                {discount > 0 && rewardAmount > 0 && !stacking && (
                  <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.45)", lineHeight: 1.5 }}>
                    Coupons and reward discounts don't combine, so the bigger one is used.
                  </div>
                )}
                {savings > 0.004 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.6)", fontSize: "13px" }}>
                    <span>You save</span>
                    <span>${savings.toFixed(2)}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.6)", fontSize: "14px" }}>
                  <span>Shipping</span>
                  <span>FREE</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "16px", borderTop: "1px solid rgba(255,255,255,0.05)", fontSize: "20px", fontWeight: "900" }}>
                  <span>TOTAL</span>
                  <span style={{ color: "#FF6A00", textAlign: "right" }}>${total.toFixed(2)}<LocalPrice usd={total} block style={{ fontSize: "13px" }} /></span>
                </div>
                {rewardQuote?.earnPoints > 0 && (
                  <div style={{ background: "rgba(255,106,0,0.08)", border: "1px solid rgba(255,106,0,0.25)", borderRadius: "12px", padding: "10px 12px", fontSize: "13px", fontWeight: 800, color: "#FF8A3D" }}>
                    ★ {user ? `You'll earn ${rewardQuote.earnPoints.toLocaleString()} reward points with this order` : `Log in to earn ${rewardQuote.earnPoints.toLocaleString()} reward points with this order`}
                  </div>
                )}
              </div>

              {/* Add Coupon Code section */}
              <div style={{ borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "24px", marginBottom: "32px" }}>
                <label style={{ display: "block", fontSize: "10px", fontWeight: "900", color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "8px" }}>
                  Add Coupon Code
                </label>
                <p style={{ fontSize: "12px", color: "rgba(255,255,255,0.5)", lineHeight: "1.5", marginBottom: "16px" }}>
                  If you currently have a coupon code, you can place it here and redeem it.
                </p>
                <div style={{ display: "flex", gap: "8px" }}>
                  <input
                    type="text"
                    placeholder="AMPEX20"
                    value={coupon}
                    onChange={(e) => setCoupon(e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: "rgba(0,0,0,0.3)",
                      border: "1px solid rgba(255,255,255,0.05)",
                      borderRadius: "12px",
                      padding: "12px 16px",
                      color: "white",
                      fontSize: "13px",
                      fontWeight: "700",
                      outline: "none"
                    }}
                  />
                  <button
                    type="button"
                    onClick={applyCoupon}
                    style={{
                      background: "#FF6A00",
                      color: "white",
                      border: "none",
                      borderRadius: "12px",
                      padding: "12px 24px",
                      fontSize: "12px",
                      fontWeight: "900",
                      textTransform: "uppercase",
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                  >
                    REDEEM
                  </button>
                </div>
                {couponMessage && (
                  <div style={{ marginTop: "10px", fontSize: "12px", fontWeight: "800", color: couponMessage.includes("Invalid") ? "#ef4444" : "#22c55e", textTransform: "uppercase" }}>
                    {couponMessage}
                  </div>
                )}
              </div>

              {!user && items.length > 0 && (
                <div style={{ background: "rgba(255,106,0,0.08)", border: "1px solid rgba(255,106,0,0.3)", borderRadius: "14px", padding: "12px 14px", fontSize: "13px", lineHeight: 1.5, color: "rgba(255,255,255,0.85)", marginBottom: "12px" }}>
                  You need a free AMPEX account to check out. Your bag is saved while you sign in or sign up.
                </div>
              )}
              <button
                onClick={() => {
                  if (items.length > 0) {
                    // an account is needed to buy anything (the bag stays in this browser)
                    if (!user) { navigate("/login", { state: { from: "/cart", message: "Please sign in or create a free account to check out. Your bag is saved." } }); return; }
                    if (!cardholderName && user?.name) setCardholderName(user.name);
                    setShowCheckout(true);
                  }
                }}

                style={{ width: "100%", background: "#FF6A00", color: "white", border: "none", borderRadius: "100px", padding: "18px", fontSize: "14px", fontWeight: "900", textTransform: "uppercase", cursor: items.length > 0 ? "pointer" : "not-allowed", opacity: items.length > 0 ? 1 : 0.5, display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", transition: "all 0.3s" }}
                onMouseEnter={e => { if(items.length > 0) { e.currentTarget.style.transform = "scale(1.02)"; e.currentTarget.style.boxShadow = "0 10px 30px rgba(255,106,0,0.3)"; } }}
                onMouseLeave={e => { e.currentTarget.style.transform = "scale(1)"; e.currentTarget.style.boxShadow = "none"; }}
              >
                {user ? "CHECKOUT" : "SIGN IN TO CHECK OUT"} <ChevronRight size={18} />
              </button>

              <Link to="/shop" style={{ textDecoration: "none" }}>
                <button
                  type="button"
                  style={{
                    width: "100%",
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid rgba(255,255,255,0.05)",
                    color: "white",
                    borderRadius: "100px",
                    padding: "16px",
                    fontSize: "13px",
                    fontWeight: "900",
                    textTransform: "uppercase",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    marginTop: "16px",
                    transition: "all 0.3s"
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.08)";
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)";
                    e.currentTarget.style.transform = "scale(1.02)";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.03)";
                    e.currentTarget.style.borderColor = "rgba(255,255,255,0.05)";
                    e.currentTarget.style.transform = "scale(1)";
                  }}
                >
                  <ArrowLeft size={16} /> CONTINUE SHOPPING
                </button>
              </Link>
            </div>

          </div>
        </div>

        {/* SECURE CHECKOUT MODAL OVERLAY */}
        {showCheckout && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0, 0, 0, 0.85)", backdropFilter: "blur(12px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: "20px" }}>
            <div style={{ background: "#161616", border: "1px solid rgba(255, 106, 0, 0.2)", borderRadius: "32px", width: "100%", maxWidth: "500px", padding: "40px", position: "relative", boxShadow: "0 30px 60px rgba(0, 0, 0, 0.8), 0 0 100px rgba(255, 106, 0, 0.05)", color: "white", maxHeight: "90vh", overflowY: "auto" }}>
              <button
                type="button"
                onClick={() => { setShowCheckout(false); setIsSuccess(false); setIsProcessing(false); }}
                style={{ position: "absolute", top: "24px", right: "24px", background: "rgba(255,255,255,0.05)", border: "none", borderRadius: "50%", width: "36px", height: "36px", display: "flex", alignItems: "center", justifyContent: "center", color: "white", cursor: "pointer", fontWeight: "bold", fontSize: "16px" }}
              >
                ✕
              </button>
              {isSuccess ? (
                <div style={{ textAlign: "center", padding: "20px 0" }}>
                  <div style={{ width: "80px", height: "80px", background: "rgba(255, 106, 0, 0.1)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 24px", border: "2px solid #FF6A00" }}>
                    <CheckCircle2 size={48} color="#FF6A00" />
                  </div>
                  <h3 style={{ fontSize: "28px", fontWeight: "950", textTransform: "uppercase", marginBottom: "16px" }}>PAYMENT SUCCESSFUL</h3>
                  <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "15px", lineHeight: "1.6", marginBottom: "24px" }}>
                    {(() => {
                      const paidItems = receiptItems || items;
                      const hasPass = paidItems.some(isTicket);
                      const hasOtherItems = paidItems.some(item => !isTicket(item));

                      if (hasPass && !hasOtherItems) {
                        return successMessages.msg_spectator;
                      } else if (!hasPass && hasOtherItems) {
                        return successMessages.msg_shop;
                      } else {
                        return successMessages.msg_combined;
                      }
                    })()}
                  </p>

                  {paidBreakdown?.pointsEarned > 0 && (
                    <div role="status" style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.35)", borderRadius: "16px", padding: "14px 16px", marginBottom: "20px" }}>
                      <div style={{ fontSize: "15px", fontWeight: 900, color: "#22c55e" }}>🎉 Congratulations! You earned {paidBreakdown.pointsEarned.toLocaleString()} points for your purchase on Ampex World Records.</div>
                      {paidBreakdown.pointsBalance != null && <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.7)", marginTop: "4px" }}>Your points balance is now {Number(paidBreakdown.pointsBalance).toLocaleString()}. See them in Profile → My Rewards.</div>}
                    </div>
                  )}

                  {/* ORDER RECEIPT — shows sizes per item */}
                  <div style={{ background: "rgba(255,106,0,0.05)", border: "1px solid rgba(255,106,0,0.15)", borderRadius: "16px", padding: "18px", marginBottom: "28px", textAlign: "left" }}>
                    <div style={{ fontSize: "9px", fontWeight: "900", color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "12px" }}>ORDER RECEIPT</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {(receiptItems || items).map((item, i) => (
                        <div key={`receipt-${item.id}-${i}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                          <div>
                            <div style={{ fontSize: "13px", fontWeight: "800", color: "white" }}>{item.qty}x {item.title}</div>
                            {(item.size || item.color) && (
                              <div style={{ display: "flex", gap: "4px", marginTop: "3px", flexWrap: "wrap" }}>
                                {item.size && <span style={{ background: "rgba(255,106,0,0.15)", color: "#FF6A00", fontSize: "9px", fontWeight: "900", padding: "1px 7px", borderRadius: "4px", textTransform: "uppercase" }}>{item.size}</span>}
                                {item.color && <span style={{ background: "rgba(255,255,255,0.05)", color: "#aaa", fontSize: "9px", fontWeight: "800", padding: "1px 7px", borderRadius: "4px" }}>{item.color}</span>}
                              </div>
                            )}
                          </div>
                          <span style={{ fontSize: "13px", fontWeight: "900", color: "#FF6A00", whiteSpace: "nowrap" }}>${(item.price * item.qty).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", marginTop: "12px", paddingTop: "10px", display: "flex", justifyContent: "space-between" }}>
                      <span style={{ fontSize: "12px", fontWeight: "900", color: "rgba(255,255,255,0.5)" }}>TOTAL PAID</span>
                      <span style={{ fontSize: "16px", fontWeight: "950", color: "white" }}>${(paidBreakdown ? Number(paidBreakdown.total) : total).toFixed(2)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => { setShowCheckout(false); setIsSuccess(false); setReceiptItems(null); setItems([]); localStorage.removeItem("rogue_cart_items"); }}
                    style={{ background: "#FF6A00", color: "white", border: "none", borderRadius: "100px", padding: "16px 36px", fontSize: "14px", fontWeight: "900", textTransform: "uppercase", cursor: "pointer", boxShadow: "0 10px 20px rgba(255,106,0,0.3)" }}
                  >
                    CONTINUE SHOPPING
                  </button>
                </div>
              ) : isProcessing ? (
                <div style={{ textAlign: "center", padding: "40px 0" }}>
                  <div style={{ width: "50px", height: "50px", border: "4px solid rgba(255,106,0,0.1)", borderTop: "4px solid #FF6A00", borderRadius: "50%", margin: "0 auto 24px", animation: "spin 1s linear infinite" }} />
                  <h3 style={{ fontSize: "20px", fontWeight: "900", textTransform: "uppercase", marginBottom: "12px" }}>SECURE PAYMENT</h3>
                  <p style={{ color: "rgba(255,255,255,0.4)", fontSize: "14px" }}>One moment… connecting to Stripe, our secure payment partner.</p>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setFormError("");

                    const validationErr = validateCardDetails();
                    if (validationErr) {
                      setFormError(validationErr);
                      return;
                    }

                    setIsProcessing(true);
                    try {
                      const payload = {
                        customerName: cardholderName,
                        customerEmail: (user?.email || buyerEmail).trim(),
                        shippingAddress: needsShipping ? shippingAddress : 'Digital Delivery',
                        items: items.map(item => ({
                          id: item.id,
                          type: item.type || 'product',
                          eventId: item.eventId || null,
                          title: item.title,
                          price: parseFloat(item.price),
                          qty: parseInt(item.qty),
                          size: item.size || null,
                          color: item.color || null,
                          notes: item.notes || null
                        })),
                        subtotal: parseFloat(subtotal),
                        discount: parseFloat(discount),
                        total: parseFloat(total),
                        userId: user?.id || null,
                        couponCode: appliedCoupon?.code || null,
                        redeemPoints: pointsUsed || 0
                      };

                      const placed = await apiCall("/shop/checkout", "POST", payload, user?.token);
                      setPaidBreakdown(placed?.breakdown || null);
                      if (placed?.checkoutUrl) {
                        goToCheckout(placed.checkoutUrl); // pay on Stripe; we come back to this page
                        return;
                      }
                      setIsProcessing(false);
                      setIsSuccess(true);
                    } catch (err) {
                      setIsProcessing(false);
                      setFormError(err.message || 'Server error during payment.');
                    }
                  }}
                  style={{ display: "flex", flexDirection: "column", gap: "24px" }}
                >
                  <div>
                    <span style={{ fontSize: "11px", fontWeight: "900", color: "#FF6A00", letterSpacing: "0.1em", textTransform: "uppercase" }}>SECURE CHECKOUT</span>
                    <h3 style={{ fontSize: "24px", fontWeight: "950", textTransform: "uppercase", marginTop: "4px" }}>ORDER SUMMARY</h3>
                  </div>

                  {formError && (
                    <div style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid #EF4444", color: "#EF4444", padding: "12px", borderRadius: "12px", fontSize: "12px", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px", textAlign: "left" }}>
                      <AlertCircle size={16} /> {formError}
                    </div>
                  )}

                  <div style={{ background: "rgba(255, 106, 0, 0.05)", border: "1px dashed rgba(255, 106, 0, 0.2)", borderRadius: "16px", padding: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
                    {items.map((item, i) => (
                      <div key={`modal-${item.id}-${i}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
                        <div style={{ textAlign: "left", flex: 1 }}>
                          <div style={{ fontSize: "14px", fontWeight: "800", color: "white" }}>{item.qty}x {item.title}</div>
                          {(item.size || item.color) && (
                            <div style={{ display: "flex", gap: "5px", marginTop: "4px", flexWrap: "wrap" }}>
                              {item.size && <span style={{ background: "rgba(255,106,0,0.12)", color: "#FF6A00", fontSize: "9px", fontWeight: "900", padding: "2px 8px", borderRadius: "4px", textTransform: "uppercase", letterSpacing: "0.03em" }}>{item.size}</span>}
                              {item.color && <span style={{ background: "rgba(255,255,255,0.06)", color: "#aaa", fontSize: "9px", fontWeight: "800", padding: "2px 8px", borderRadius: "4px" }}>{item.color}</span>}
                            </div>
                          )}
                        </div>
                        <div style={{ textAlign: "right", fontSize: "14px", fontWeight: "900", color: "#FF6A00", whiteSpace: "nowrap" }}>
                          ${(item.price * item.qty).toFixed(2)}
                        </div>
                      </div>
                    ))}
                    {[
                      couponPart > 0 && [`Discount${appliedCoupon ? ` (${appliedCoupon.code})` : ""}`, couponPart],
                      rewardPart > 0 && [`${rewardQuote?.level} reward`, rewardPart],
                      pointsPart > 0 && [`${pointsUsed.toLocaleString()} reward points`, pointsPart],
                    ].filter(Boolean).map(([label, amt]) => (
                      <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ fontSize: "14px", fontWeight: "800", color: "#22c55e" }}>{label}</div>
                        <div style={{ fontSize: "14px", fontWeight: "900", color: "#22c55e" }}>-${amt.toFixed(2)}</div>
                      </div>
                    ))}
                    <div style={{ borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "12px", display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
                      <div style={{ fontSize: "11px", fontWeight: "900", color: "rgba(255,255,255,0.4)" }}>TOTAL DUE</div>
                      <div style={{ fontSize: "20px", fontWeight: "950", color: "#FF6A00", textAlign: "right" }}>${total.toFixed(2)}<LocalPrice usd={total} block style={{ fontSize: "13px" }} /></div>
                    </div>
                    {user && rewardQuote?.earnPoints > 0 && <div style={{ fontSize: "12px", fontWeight: 800, color: "#FF8A3D" }}>★ This order earns {rewardQuote.earnPoints.toLocaleString()} reward points once payment is confirmed</div>}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    {!user && (
                      <div style={{ textAlign: "left" }}>
                        <label style={{ display: "block", fontSize: "10px", fontWeight: "900", color: "rgba(255,255,255,0.4)", marginBottom: "8px", textTransform: "uppercase" }}>EMAIL FOR RECEIPT</label>
                        <input type="email" autoComplete="email" placeholder="you@example.com" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} style={{ width: "100%", background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.05)", borderRadius: "12px", padding: "14px 18px", color: "white", outline: "none", fontSize: "13px" }} />
                      </div>
                    )}
                    {needsShipping && (
                    <div style={{ textAlign: "left" }}>
                      <label style={{ display: "block", fontSize: "10px", fontWeight: "900", color: "rgba(255,255,255,0.4)", marginBottom: "8px", textTransform: "uppercase" }}>SHIPPING ADDRESS</label>
                      <textarea placeholder="123 Main St, New York, NY 10001" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} style={{ width: "100%", background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.05)", borderRadius: "12px", padding: "14px 18px", color: "white", outline: "none", fontSize: "13px", minHeight: "60px", fontFamily: "inherit" }} />
                    </div>
                    )}
                    <div style={{ textAlign: "left" }}>
                      <label style={{ display: "block", fontSize: "10px", fontWeight: "900", color: "rgba(255,255,255,0.4)", marginBottom: "8px", textTransform: "uppercase" }}>FULL NAME</label>
                      <input type="text" autoComplete="name" placeholder="John Doe" value={cardholderName} onChange={(e) => setCardholderName(e.target.value)} style={{ width: "100%", background: "#0A0A0A", border: "1px solid rgba(255,255,255,0.05)", borderRadius: "12px", padding: "14px 18px", color: "white", outline: "none", fontSize: "13px" }} />
                    </div>
                    <p style={{ margin: 0, fontSize: "12px", color: "rgba(255,255,255,0.5)", lineHeight: 1.5, textAlign: "left" }}>
                      Next you'll enter your card on Stripe's secure payment page. Your card details are never stored on our site.
                    </p>
                  </div>

                  <button
                    type="submit"
                    style={{ background: "#FF6A00", color: "white", border: "none", borderRadius: "100px", padding: "18px", fontSize: "14px", fontWeight: "900", textTransform: "uppercase", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", boxShadow: "0 10px 20px rgba(255,106,0,0.3)", marginTop: "8px" }}
                  >
                    <span>{total > 0 ? `CONTINUE TO SECURE PAYMENT · $${total.toFixed(2)}` : "PLACE ORDER"}</span> <Shield size={16} />
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        <Footer />
      </div>
    </PageTransition>
  );
};

export default Cart;
