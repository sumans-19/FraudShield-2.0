import networkx as nx

def build_graph(data):
    """Builds a NetworkX directed graph from the generated JSON data."""
    G = nx.DiGraph()
    for node in data["nodes"]:
        G.add_node(node["id"], **node)
    for edge in data["edges"]:
        G.add_edge(edge["source"], edge["target"], **edge)
    return G

def detect_fraud_clusters(G):
    """
    Identifies connected components (weakly connected since it's a directed graph)
    and calculates aggregate risk metrics for each cluster.
    """
    # Use weakly connected components to find clusters regardless of edge direction
    clusters = list(nx.weakly_connected_components(G))
    
    analyzed_clusters = []
    
    for i, cluster_nodes in enumerate(clusters):
        total_victims = 0
        total_amount_lost = 0
        num_mules = 0
        
        for node_id in cluster_nodes:
            node_data = G.nodes[node_id]
            if node_data.get("type") == "victim":
                total_victims += 1
                total_amount_lost += node_data.get("amount_lost", 0)
            elif node_data.get("type") == "mule_account":
                num_mules += 1
                
        # Risk score formula as requested
        risk_score = (total_amount_lost / 100000) + (total_victims * 2) + (num_mules * 1.5)
        risk_score = min(round(risk_score, 2), 100.0) # Cap at 100
        
        if total_victims > 0: # Only return clusters that actually have victims
            analyzed_clusters.append({
                "cluster_id": f"cluster_{i+1}",
                "node_count": len(cluster_nodes),
                "total_victims": total_victims,
                "total_amount_lost": total_amount_lost,
                "num_mule_accounts": num_mules,
                "risk_score": risk_score
            })
            
    # Sort descending by risk score
    return sorted(analyzed_clusters, key=lambda x: x["risk_score"], reverse=True)

def find_central_nodes(G, top_n=5):
    """
    Identifies the most 'connected' nodes using degree centrality.
    These are usually the kingpins or shared devices.
    """
    centrality = nx.degree_centrality(G)
    
    # Sort by centrality score descending
    sorted_centrality = sorted(centrality.items(), key=lambda item: item[1], reverse=True)
    
    top_nodes = []
    for node_id, score in sorted_centrality[:top_n]:
        node_data = G.nodes[node_id].copy()
        node_data["centrality_score"] = round(score, 3)
        top_nodes.append(node_data)
        
    return top_nodes
