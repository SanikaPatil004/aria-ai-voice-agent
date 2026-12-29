import { useEffect, useState } from "react";

import {
  Package,
  Truck,
  CheckCircle,
  Clock,
  Search,
  RotateCcw,
  ShoppingBag,
  CreditCard,
  MapPin,
  XCircle,
  AlertCircle,
  LoaderCircle
} from "lucide-react";

const ORDERS_API =
  "http://127.0.0.1:5000/api/orders";


// ============================================
// CONVERT DATABASE ORDER TO UI FORMAT
// ============================================

function formatOrder(order) {

  return {

    id: order.order_id,

    customer:
      order.customer_name || "Unknown customer",

    product:
      Array.isArray(order.items)
        ? order.items.join(", ")
        : typeof order.items === "object" &&
          order.items !== null
        ? Object.values(order.items).join(", ")
        : String(order.items || "Product unavailable"),

    price: Number(order.amount) || 0,

    payment: order.payment || "Not available",

    status: order.status || "Unknown",

    courier: order.courier || "Not assigned",

    tracking: order.tracking || "Not available",

    delivery:
      order.expected_delivery ||
      order.delivered ||
      "Not available"

  };

}


// ============================================
// FORMAT PRICE
// ============================================

function formatPrice(price) {

  return `₹${price.toLocaleString("en-IN")}`;

}


// ============================================
// ORDER STATUS CLASS
// ============================================

function getStatusClass(status) {

  switch (status) {

    case "Delivered":
      return "delivered";

    case "Processing":
      return "processing";

    case "Shipped":
      return "shipped";

    case "Out for Delivery":
      return "out-delivery";

    case "Cancelled":
      return "cancelled";

    default:
      return "";

  }

}


// ============================================
// ORDERS PAGE
// ============================================

export default function OrdersPage() {

  const [orders, setOrders] = useState([]);

  const [search, setSearch] = useState("");

  const [filter, setFilter] = useState("All");

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] = useState("");

  const [lastUpdated, setLastUpdated] =
    useState(null);


  // ==========================================
  // FETCH REAL POSTGRESQL ORDERS
  // ==========================================

  const loadOrders = async (
    signal,
    manualRefresh = false
  ) => {

    try {

      if (manualRefresh) {

        setRefreshing(true);

      } else {

        setLoading(true);

      }

      setError("");

      const response = await fetch(

        ORDERS_API,

        { signal }

      );

      const data = await response.json();

      if (!response.ok || !data.success) {

        throw new Error(

          data.error ||
          "Unable to retrieve orders."

        );

      }

      if (!Array.isArray(data.orders)) {

        throw new Error(
          "Invalid orders received from server."
        );

      }

      const databaseOrders =
        data.orders.map(formatOrder);

      setOrders(databaseOrders);

      setLastUpdated(
        new Date().toLocaleTimeString()
      );

    } catch (err) {

      if (err.name === "AbortError") {

        return;

      }

      console.error(
        "Orders API error:",
        err
      );

      setError(

        err.message === "Failed to fetch"

          ? "Unable to connect to the backend. Please check that the Flask server is available."

          : err.message ||
            "Something went wrong."

      );

    } finally {

      if (!signal?.aborted) {

        setLoading(false);

        setRefreshing(false);

      }

    }

  };


  // ==========================================
  // INITIAL DATABASE REQUEST
  // ==========================================

  useEffect(() => {

    const controller = new AbortController();

    loadOrders(controller.signal);

    return () => {

      controller.abort();

    };

  }, []);


  // ==========================================
  // REFRESH REAL DATABASE DATA
  // ==========================================

  const refreshOrders = () => {

    if (refreshing || loading) return;

    loadOrders(undefined, true);

  };


  // ==========================================
  // SEARCH AND FILTER
  // ==========================================

  const filteredOrders = orders.filter(

    (order) => {

      const query =
        search.toLowerCase().trim();

      const matchesSearch = [

        order.id,

        order.customer,

        order.product,

        order.tracking,

        order.courier

      ].some((value) =>

        String(value || "")
          .toLowerCase()
          .includes(query)

      );


      const matchesFilter =

        filter === "All" ||

        order.status === filter;


      return matchesSearch && matchesFilter;

    }

  );


  // ==========================================
  // LIVE ORDER STATISTICS
  // ==========================================

  const processingCount = orders.filter(

    (order) =>

      order.status === "Processing"

  ).length;


  const deliveredCount = orders.filter(

    (order) =>

      order.status === "Delivered"

  ).length;


  const inTransitCount = orders.filter(

    (order) =>

      order.status === "Shipped" ||

      order.status === "Out for Delivery"

  ).length;


  // ==========================================
  // USER INTERFACE
  // ==========================================

  return (

    <div className="orders-page">


      {/* PAGE HEADER */}

      <div className="page-title">

        <div>

          <h1>Sample Orders</h1>

          <p>

            Explore Aura Skincare's simulated
            customer orders stored in PostgreSQL.

          </p>

        </div>


        <button

          className="secondary-btn"

          onClick={refreshOrders}

          disabled={loading || refreshing}

        >

          {refreshing ? (

            <LoaderCircle
              size={17}
              className="orders-spinner"
            />

          ) : (

            <RotateCcw size={17} />

          )}

          {refreshing
            ? "Refreshing..."
            : "Refresh Orders"}

        </button>

      </div>


      {/* LAST DATABASE UPDATE */}

      {lastUpdated && !error && (

        <div className="orders-live-info">

          <span className="orders-live-dot"></span>

          Connected to PostgreSQL

          <span>•</span>

          Last updated: {lastUpdated}

        </div>

      )}


      {/* DATABASE ERROR */}

      {error && (

        <div
          className="orders-api-error"
          role="alert"
        >

          <AlertCircle size={22} />

          <div>

            <strong>Unable to load orders</strong>

            <p>{error}</p>

          </div>


          <button

            className="secondary-btn"

            onClick={refreshOrders}

            disabled={refreshing}

          >

            Try again

          </button>

        </div>

      )}


      {/* LOADING STATE */}

      {loading && (

        <div className="page-card orders-loading">

          <LoaderCircle
            size={38}
            className="orders-spinner"
          />

          <h2>Loading orders...</h2>

          <p>

            Retrieving the latest records
            from PostgreSQL.

          </p>

        </div>

      )}


      {/* ORDER STATISTICS */}

      {!loading && (

        <div className="orders-stats">


          <div className="page-card order-stat">

            <div className="order-stat-icon purple">

              <Package size={24} />

            </div>

            <div>

              <p>Total Orders</p>

              <h2>{orders.length}</h2>

            </div>

          </div>


          <div className="page-card order-stat">

            <div className="order-stat-icon orange">

              <Clock size={24} />

            </div>

            <div>

              <p>Processing</p>

              <h2>{processingCount}</h2>

            </div>

          </div>


          <div className="page-card order-stat">

            <div className="order-stat-icon blue">

              <Truck size={24} />

            </div>

            <div>

              <p>In Transit</p>

              <h2>{inTransitCount}</h2>

            </div>

          </div>


          <div className="page-card order-stat">

            <div className="order-stat-icon green">

              <CheckCircle size={24} />

            </div>

            <div>

              <p>Delivered</p>

              <h2>{deliveredCount}</h2>

            </div>

          </div>

        </div>

      )}


      {/* SEARCH AND FILTER */}

      {!loading && (

        <div className="page-card orders-toolbar">

          <div>

            <h2>Order Directory</h2>

            <p>

              Search and inspect database orders.

            </p>

          </div>


          <div className="orders-filters">

            <div className="history-search">

              <Search size={19} />

              <input

                placeholder="Search orders..."

                value={search}

                onChange={(event) =>

                  setSearch(event.target.value)

                }

              />

            </div>


            <select

              value={filter}

              onChange={(event) =>

                setFilter(event.target.value)

              }

            >

              <option>All</option>

              <option>Processing</option>

              <option>Shipped</option>

              <option>Out for Delivery</option>

              <option>Delivered</option>

              <option>Cancelled</option>

            </select>

          </div>

        </div>

      )}


      {/* REAL DATABASE ORDER CARDS */}

      {!loading && (

        <div className="orders-grid">

          {filteredOrders.map((order) => (

            <div

              className="page-card order-card"

              key={order.id}

            >


              {/* PRODUCT HEADER */}

              <div className="order-card-header">

                <div className="order-product-icon">

                  <ShoppingBag size={25} />

                </div>


                <span

                  className={`order-status ${
                    getStatusClass(order.status)
                  }`}

                >

                  {order.status}

                </span>

              </div>


              {/* PRODUCT DETAILS */}

              <div className="order-product">

                <span>{order.id}</span>

                <h2>{order.product}</h2>

                <p>{order.customer}</p>

              </div>


              {/* PRICE AND PAYMENT */}

              <div className="order-price-row">

                <strong>

                  {formatPrice(order.price)}

                </strong>


                <span>

                  <CreditCard size={15} />

                  {order.payment}

                </span>

              </div>


              <div className="order-divider"></div>


              {/* SHIPPING DETAILS */}

              <div className="order-info">


                <div>

                  <Truck size={18} />

                  <div>

                    <span>Courier</span>

                    <strong>

                      {order.courier}

                    </strong>

                  </div>

                </div>


                <div>

                  <Package size={18} />

                  <div>

                    <span>Tracking ID</span>

                    <strong>

                      {order.tracking}

                    </strong>

                  </div>

                </div>


                <div>

                  <MapPin size={18} />

                  <div>

                    <span>Delivery information</span>

                    <strong>

                      {order.delivery}

                    </strong>

                  </div>

                </div>

              </div>


              {/* CANCELLATION ELIGIBILITY */}

              <div

                className={`cancellation-info ${
                  order.status === "Processing"
                    ? "eligible"
                    : "not-eligible"
                }`}

              >

                {order.status === "Processing" ? (

                  <>

                    <CheckCircle size={17} />

                    Eligible for cancellation

                  </>

                ) : (

                  <>

                    <XCircle size={17} />

                    Not eligible for cancellation

                  </>

                )}

              </div>

            </div>

          ))}

        </div>

      )}


      {/* NO MATCHING ORDERS */}

      {!loading && !error &&
        filteredOrders.length === 0 && (

          <div className="page-card orders-empty">

            <AlertCircle size={38} />

            <h2>No orders found</h2>

            <p>

              Try changing your search or filter.

            </p>

          </div>

        )}


      {/* STORE CANCELLATION POLICY */}

      <div className="orders-policy">

        <AlertCircle size={21} />

        <div>

          <strong>Cancellation policy</strong>

          <p>

            Only orders with Processing status can
            be cancelled, after customer verification
            and explicit confirmation.

          </p>

        </div>

      </div>

    </div>

  );

}