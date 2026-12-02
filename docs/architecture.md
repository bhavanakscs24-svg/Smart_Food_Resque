# System Architecture

## Architecture Diagram

```mermaid
graph TB
    subgraph Client["Frontend (React + Vite)"]
        LP[Landing Page]
        AUTH[Auth Pages]
        DONOR[Donor Dashboard]
        NGO[NGO Dashboard]
        VOL[Volunteer Dashboard]
        ADMIN[Admin Dashboard]
        MAP[Leaflet Map]
        CHARTS[Recharts Analytics]
    end

    subgraph Server["Backend (Express.js)"]
        API[REST API]
        AUTH_MW[Auth Middleware]
        RBAC[RBAC Middleware]
        VAL[Validation]
        MATCH[Matching Engine]
        QR[QR Service]
        NOTIF[Notification Service]
        EXPIRY[Expiry Job]
    end

    subgraph DB["MongoDB"]
        USERS[(Users)]
        DONATIONS[(FoodDonations)]
        CLAIMS[(DonationClaims)]
        ASSIGNMENTS[(VolunteerAssignments)]
        NOTIFICATIONS[(Notifications)]
        REQUIREMENTS[(FoodRequirements)]
        AUDIT[(AuditLogs)]
        REPORTS[(FeedbackReports)]
    end

    Client -->|HTTPS + HttpOnly Cookie| API
    API --> AUTH_MW --> RBAC
    API --> VAL
    API --> MATCH
    API --> QR
    API --> NOTIF
    EXPIRY -->|Scheduled| DB
    Server --> DB
```

## Donation Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> draft: Donor creates
    draft --> available: Donor publishes
    draft --> cancelled: Donor cancels
    available --> claim_requested: NGO submits claim
    available --> cancelled: Donor cancels
    available --> expired: Deadline passed
    claim_requested --> claimed: Donor approves
    claim_requested --> available: Donor rejects claim
    claim_requested --> cancelled: Donor cancels
    claimed --> volunteer_assigned: Volunteer accepts
    claimed --> pickup_in_progress: Direct pickup
    claimed --> cancelled: Cancelled
    volunteer_assigned --> pickup_in_progress: Volunteer starts
    volunteer_assigned --> cancelled: Cancelled
    pickup_in_progress --> picked_up: QR verified
    pickup_in_progress --> cancelled: Cancelled
    picked_up --> delivered: Volunteer delivers
    delivered --> completed: NGO confirms
    completed --> [*]
    cancelled --> [*]
    expired --> [*]
    flagged --> available: Admin clears
    flagged --> cancelled: Admin removes
```

## ER Diagram

```mermaid
erDiagram
    User {
        ObjectId _id
        string name
        string email
        string passwordHash
        string role
        object location
        object orgProfile
        object volunteerProfile
        number impactScore
        boolean isActive
    }

    FoodDonation {
        ObjectId _id
        ObjectId donorId
        string title
        string category
        number quantity
        string status
        object location
        array timeline
        object safetyChecklist
        boolean safetyFlagged
    }

    DonationClaim {
        ObjectId _id
        ObjectId donationId
        ObjectId ngoId
        number requestedQuantity
        string status
        array timeline
    }

    VolunteerAssignment {
        ObjectId _id
        ObjectId donationId
        ObjectId claimId
        ObjectId volunteerId
        string status
        string pickupQrToken
        string deliveryCode
        date pickupVerifiedAt
        date deliveryVerifiedAt
    }

    FoodRequirement {
        ObjectId _id
        ObjectId ngoId
        string title
        array categories
        number quantityNeeded
        string urgency
        boolean isActive
    }

    Notification {
        ObjectId _id
        ObjectId userId
        string type
        string title
        string message
        boolean isRead
    }

    AuditLog {
        ObjectId _id
        ObjectId actor
        string action
        string entityType
        ObjectId entityId
        date createdAt
    }

    User ||--o{ FoodDonation : "creates"
    User ||--o{ DonationClaim : "submits"
    User ||--o{ VolunteerAssignment : "accepts"
    User ||--o{ FoodRequirement : "posts"
    User ||--o{ Notification : "receives"
    FoodDonation ||--o{ DonationClaim : "has"
    DonationClaim ||--o| VolunteerAssignment : "triggers"
```

## Use Case Diagram

```mermaid
graph LR
    subgraph Actors
        D[Donor]
        N[NGO]
        V[Volunteer]
        A[Admin]
    end

    subgraph UseCases
        UC1[Register & Login]
        UC2[List Food Donation]
        UC3[Browse Donations]
        UC4[Claim Donation]
        UC5[Approve/Reject Claim]
        UC6[Accept Delivery Task]
        UC7[Verify Pickup via QR]
        UC8[Confirm Delivery]
        UC9[View Smart Matches]
        UC10[Post Requirements]
        UC11[Manage Users]
        UC12[Verify Organizations]
        UC13[View Analytics]
        UC14[Review Reports]
        UC15[View Audit Logs]
    end

    D --> UC1
    D --> UC2
    D --> UC5
    N --> UC1
    N --> UC3
    N --> UC4
    N --> UC9
    N --> UC10
    V --> UC1
    V --> UC6
    V --> UC7
    V --> UC8
    A --> UC11
    A --> UC12
    A --> UC13
    A --> UC14
    A --> UC15
```
